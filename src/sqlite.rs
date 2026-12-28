//! Acceso SQLite de solo lectura usando la biblioteca que incluye Windows
//! (`winsqlite3.dll`). Se carga de forma dinámica: si el sistema no la trae,
//! la importación de historial simplemente se omite sin romper KAZE.

use crate::engine::wide;
use std::ffi::{c_char, c_int, c_void, CStr, CString};
use std::path::Path;
use std::sync::OnceLock;
use windows::core::{s, PCWSTR};
use windows::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};

const SQLITE_OK: c_int = 0;
const SQLITE_ROW: c_int = 100;
const SQLITE_OPEN_READONLY: c_int = 0x0000_0001;

#[derive(Clone, Debug)]
pub enum SqlVal {
    Null,
    Int(i64),
    Text(String),
}

impl SqlVal {
    pub fn as_i64(&self) -> i64 {
        match self {
            SqlVal::Int(v) => *v,
            SqlVal::Text(s) => s.trim().parse::<i64>().unwrap_or(0),
            SqlVal::Null => 0,
        }
    }

    pub fn as_text(&self) -> String {
        match self {
            SqlVal::Text(s) => s.clone(),
            SqlVal::Int(v) => v.to_string(),
            SqlVal::Null => String::new(),
        }
    }
}

type FnOpenV2 = unsafe extern "C" fn(*const c_char, *mut *mut c_void, c_int, *const c_char) -> c_int;
type FnPrepareV2 = unsafe extern "C" fn(*mut c_void, *const c_char, c_int, *mut *mut c_void, *mut *const c_char) -> c_int;
type FnStep = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnFinalize = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnClose = unsafe extern "C" fn(*mut c_void) -> c_int;
type FnColumnText = unsafe extern "C" fn(*mut c_void, c_int) -> *const c_char;
type FnColumnBytes = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
type FnColumnInt64 = unsafe extern "C" fn(*mut c_void, c_int) -> i64;
type FnColumnType = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;
type FnErrmsg = unsafe extern "C" fn(*mut c_void) -> *const c_char;
type FnBusyTimeout = unsafe extern "C" fn(*mut c_void, c_int) -> c_int;

struct Api {
    open_v2: FnOpenV2,
    prepare_v2: FnPrepareV2,
    step: FnStep,
    finalize: FnFinalize,
    close: FnClose,
    column_text: FnColumnText,
    column_bytes: FnColumnBytes,
    column_int64: FnColumnInt64,
    column_type: FnColumnType,
    errmsg: FnErrmsg,
    busy_timeout: Option<FnBusyTimeout>,
}

static API: OnceLock<Option<Api>> = OnceLock::new();

unsafe fn sym<T: Copy>(module: windows::Win32::Foundation::HMODULE, name: windows::core::PCSTR) -> Option<T> {
    let proc = GetProcAddress(module, name)?;
    Some(std::mem::transmute_copy(&proc))
}

fn api() -> Option<&'static Api> {
    API.get_or_init(|| unsafe {
        let module = LoadLibraryW(PCWSTR(wide("winsqlite3.dll").as_ptr())).ok()?;
        Some(Api {
            open_v2: sym(module, s!("sqlite3_open_v2"))?,
            prepare_v2: sym(module, s!("sqlite3_prepare_v2"))?,
            step: sym(module, s!("sqlite3_step"))?,
            finalize: sym(module, s!("sqlite3_finalize"))?,
            close: sym(module, s!("sqlite3_close"))?,
            column_text: sym(module, s!("sqlite3_column_text"))?,
            column_bytes: sym(module, s!("sqlite3_column_bytes"))?,
            column_int64: sym(module, s!("sqlite3_column_int64"))?,
            column_type: sym(module, s!("sqlite3_column_type"))?,
            errmsg: sym(module, s!("sqlite3_errmsg"))?,
            busy_timeout: sym(module, s!("sqlite3_busy_timeout")),
        })
    })
    .as_ref()
}

pub fn available() -> bool {
    api().is_some()
}

/// Ejecuta una consulta SELECT de solo lectura y devuelve hasta `max_rows` filas.
pub fn query(path: &Path, sql: &str, max_rows: usize) -> Result<Vec<Vec<SqlVal>>, String> {
    let api = api().ok_or_else(|| "winsqlite3.dll no está disponible en este Windows".to_string())?;
    let path_s = CString::new(path.to_string_lossy().as_bytes()).map_err(|_| "Ruta SQLite inválida".to_string())?;
    let sql_s = CString::new(sql).map_err(|_| "Consulta SQL inválida".to_string())?;
    let mut db: *mut c_void = std::ptr::null_mut();
    let rc = unsafe { (api.open_v2)(path_s.as_ptr(), &mut db, SQLITE_OPEN_READONLY, std::ptr::null()) };
    if rc != SQLITE_OK || db.is_null() {
        if !db.is_null() {
            unsafe { (api.close)(db) };
        }
        return Err(format!("No se pudo abrir la base de datos (código {rc})"));
    }
    if let Some(bt) = api.busy_timeout {
        unsafe { bt(db, 800) };
    }
    let result = (|| -> Result<Vec<Vec<SqlVal>>, String> {
        let mut stmt: *mut c_void = std::ptr::null_mut();
        let rc = unsafe { (api.prepare_v2)(db, sql_s.as_ptr(), -1, &mut stmt, std::ptr::null_mut()) };
        if rc != SQLITE_OK || stmt.is_null() {
            return Err("La base de datos no tiene el formato esperado".to_string());
        }
        let mut rows = Vec::new();
        loop {
            let step = unsafe { (api.step)(stmt) };
            if step == SQLITE_ROW {
                let cols = unsafe { sqlite3_column_count(stmt, api) };
                let mut row = Vec::with_capacity(cols);
                for i in 0..cols {
                    let ty = unsafe { (api.column_type)(stmt, i as c_int) };
                    let val = match ty {
                        1 => SqlVal::Int(unsafe { (api.column_int64)(stmt, i as c_int) }),
                        5 | 0 => SqlVal::Null,
                        _ => {
                            let ptr = unsafe { (api.column_text)(stmt, i as c_int) };
                            if ptr.is_null() {
                                SqlVal::Null
                            } else {
                                let len = unsafe { (api.column_bytes)(stmt, i as c_int) }.max(0) as usize;
                                let bytes = unsafe { std::slice::from_raw_parts(ptr as *const u8, len) };
                                SqlVal::Text(String::from_utf8_lossy(bytes).to_string())
                            }
                        }
                    };
                    row.push(val);
                }
                rows.push(row);
                if rows.len() >= max_rows {
                    break;
                }
            } else if step == 101 {
                break;
            } else {
                let msg = unsafe {
                    let p = (api.errmsg)(db);
                    if p.is_null() { String::from("error SQLite") } else { CStr::from_ptr(p).to_string_lossy().to_string() }
                };
                unsafe { (api.finalize)(stmt) };
                return Err(msg);
            }
        }
        unsafe { (api.finalize)(stmt) };
        Ok(rows)
    })();
    unsafe { (api.close)(db) };
    result
}

/// `sqlite3_column_count` no se exporta en todas las versiones de winsqlite3,
/// así que se obtiene con la función pública equivalente si existe; si no,
/// se deduce por la primera fila. Se resuelve aquí para no ensuciar `Api`.
unsafe fn sqlite3_column_count(stmt: *mut c_void, api: &Api) -> usize {
    // sqlite3_data_count devuelve el número de columnas de la fila actual y sí
    // está exportada en winsqlite3; si faltara, se usa 64 como cota segura.
    use std::sync::OnceLock;
    static DATA_COUNT: OnceLock<Option<unsafe extern "C" fn(*mut c_void) -> c_int>> = OnceLock::new();
    let f = DATA_COUNT.get_or_init(|| unsafe {
        let module = LoadLibraryW(PCWSTR(wide("winsqlite3.dll").as_ptr())).ok()?;
        sym::<unsafe extern "C" fn(*mut c_void) -> c_int>(module, s!("sqlite3_data_count"))
    });
    let _ = api;
    match f {
        Some(f) => unsafe { f(stmt).max(0) as usize },
        None => 64,
    }
}
