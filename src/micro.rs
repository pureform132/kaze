//! Catálogo de micro-funciones pensadas para el uso diario de KAZE:
//! sonido de fondo, pestañas y privacidad. En 0.4.0 se retiraron las de
//! bienestar (respiración, Head Cleanse, binaurales, Eye Support, Light/Noise
//! Mute, pausa programada y modo enfoque) para dejar el navegador más ligero.
//!
//! Cada entrada declara si está implementada, si tiene interruptor propio y
//! qué acción de la interfaz la abre. El estado de los interruptores se guarda
//! en `Settings` (campos propios o el mapa `micro`).

use crate::state::Settings;
use serde_json::{json, Value};

pub struct MicroDef {
    pub id: &'static str,
    pub name: &'static str,
    pub category: &'static str,
    pub description: &'static str,
    /// Acción que ejecuta la interfaz: `panel:<id>`, `settings:<sección>`, `cmd:<acción>` o `none`.
    pub action: &'static str,
    pub action_label: &'static str,
    /// Campo de `Settings` que respalda el interruptor (None = no tiene interruptor propio).
    pub setting: Option<&'static str>,
    pub default_on: bool,
    pub status: &'static str,
}

macro_rules! micro {
    ($id:expr, $name:expr, $cat:expr, $desc:expr, $action:expr, $label:expr, $setting:expr, $default:expr, $status:expr) => {
        MicroDef {
            id: $id,
            name: $name,
            category: $cat,
            description: $desc,
            action: $action,
            action_label: $label,
            setting: $setting,
            default_on: $default,
            status: $status,
        }
    };
}

pub const CATALOG: &[MicroDef] = &[
    // ---------------------------------------------------------------- Sonido (1)
    micro!(
        "soundscapes",
        "Sonidos de fondo",
        "Sonido",
        "Lluvia, viento, olas, bosque, chimenea, nieve, ruido marrón, ruido rosa y café sintetizados en tiempo real, con volumen y temporizador. Sigue sonando mientras navegas.",
        "panel:soundscapes",
        "Escuchar",
        None,
        true,
        "Implementada"
    ),
    // ---------------------------------------------------------------- Pestañas (10)
    micro!(
        "tab_sleep",
        "Dormir pestañas (Sleep)",
        "Pestañas",
        "Libera la vista WebView2 de una pestaña sin cerrarla y reanuda después el scroll, los campos y el vídeo donde estabas.",
        "cmd:sleep_tab",
        "Dormir la activa",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "tab_reopen",
        "Deshacer cierre de pestaña",
        "Pestañas",
        "Reabre la última pestaña cerrada (Ctrl+Shift+T) con su URL y su espacio de trabajo.",
        "cmd:reopen_tab",
        "Reabrir",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "tab_duplicate",
        "Duplicar pestaña",
        "Pestañas",
        "Crea una copia de la pestaña activa en el mismo espacio de trabajo.",
        "cmd:duplicate_tab",
        "Duplicar",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "tab_pin_mute",
        "Fijar y silenciar pestañas",
        "Pestañas",
        "Marca pestañas importantes para que no se pierdan y silencia solo las que hacen ruido.",
        "cmd:pin_mute_tab",
        "Fijar / silenciar",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "tab_cleanup",
        "Limpieza de pestañas",
        "Pestañas",
        "Cierra pestañas duplicadas o las que quedan a la derecha de la activa sin tocar las fijadas.",
        "cmd:tab_cleanup",
        "Cerrar duplicadas",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "tab_animations",
        "Animaciones de pestañas",
        "Pestañas",
        "Transición suave al cambiar de pestaña, al abrirla y al cerrarla (se desactiva con «Reducir movimiento»).",
        "settings:look",
        "Ver ajuste",
        Some("tab_animations"),
        true,
        "Implementada"
    ),
    micro!(
        "tab_drop_open",
        "Soltar enlaces en la barra de pestañas",
        "Pestañas",
        "Arrastra una URL desde otra pestaña, otro navegador o una app y suéltala sobre la barra superior: se abre como pestaña nueva. También acepta listas de enlaces.",
        "none",
        "Arrastra un enlace",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "session_restore",
        "Restaurar sesión anterior",
        "Pestañas",
        "Al reabrir KAZE recupera pestañas, espacios, pestañas dormidas y su estado de scroll o vídeo.",
        "settings:search",
        "Ver ajuste",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "workspaces",
        "Espacios de trabajo",
        "Pestañas",
        "Agrupa pestañas por contexto (Personal, Trabajo, Estudio…) y cambia entre ellos con un clic.",
        "cmd:cycle_workspace",
        "Cambiar espacio",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "command_palette",
        "Paleta de comandos y pestañas",
        "Pestañas",
        "Ctrl+Shift+P abre un buscador instantáneo para saltar a cualquier pestaña o lanzar acciones de KAZE sin soltar el teclado.",
        "cmd:command_palette",
        "Abrir paleta",
        None,
        true,
        "Implementada"
    ),
    // ---------------------------------------------------------------- Privacidad (10)
    micro!(
        "browser_import",
        "Importar datos de otro navegador",
        "Privacidad",
        "Detecta Chrome, Edge, Brave, Opera, Vivaldi y Firefox en tu equipo e importa historial, marcadores y extensiones (con sus límites reales).",
        "panel:import",
        "Importar datos",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "ad_block",
        "Bloqueo de anuncios",
        "Privacidad",
        "Filtro nativo en Rust: corta dominios publicitarios antes de que se descarguen o dibujen.",
        "settings:privacy",
        "Configurar",
        Some("ad_block"),
        true,
        "Implementada"
    ),
    micro!(
        "tracker_block",
        "Bloqueo de rastreadores",
        "Privacidad",
        "Bloquea analítica y seguimiento de terceros (Google Analytics, Meta, Hotjar y más) con contador por pestaña.",
        "settings:privacy",
        "Configurar",
        Some("tracker_block"),
        true,
        "Implementada"
    ),
    micro!(
        "dnt_gpc",
        "Do Not Track + Global Privacy Control",
        "Privacidad",
        "Añade las cabeceras DNT: 1 y Sec-GPC: 1 a todas las peticiones web para pedir formalmente que no te rastreen.",
        "settings:privacy",
        "Ver ajuste",
        Some("dnt"),
        true,
        "Implementada"
    ),
    micro!(
        "https_only",
        "Solo HTTPS",
        "Privacidad",
        "Actualiza las navegaciones http:// a https:// y bloquea subrecursos http:// (salvo localhost) para evitar conexiones en claro.",
        "settings:privacy",
        "Ver ajuste",
        Some("https_only"),
        false,
        "Implementada"
    ),
    micro!(
        "clear_on_exit",
        "Limpiar datos al cerrar",
        "Privacidad",
        "Al cerrar KAZE borra caché, cookies y almacenamiento del perfil WebView2 antes de terminar el proceso.",
        "settings:privacy",
        "Ver ajuste",
        Some("clear_on_exit"),
        false,
        "Implementada"
    ),
    micro!(
        "clear_now",
        "Limpiar caché y cookies ahora",
        "Privacidad",
        "Borra al instante caché, cookies y almacenamiento web del perfil sin esperar a cerrar el navegador.",
        "cmd:clear_now",
        "Limpiar ahora",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "private_tabs",
        "Pestañas privadas (InPrivate)",
        "Privacidad",
        "Cada pestaña privada usa una sesión InPrivate de WebView2: sin historial, sin sesión guardada y sin datos al cerrarla.",
        "cmd:private_tab",
        "Abrir privada",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "proxy",
        "Proxy propio",
        "Privacidad",
        "Conecta KAZE a un proxy HTTP, HTTPS o SOCKS propio (por ejemplo Tor en 127.0.0.1:9050). KAZE no vende VPN.",
        "settings:privacy",
        "Configurar proxy",
        None,
        true,
        "Implementada"
    ),
    micro!(
        "extensions",
        "Extensiones ligeras",
        "Privacidad",
        "Instala extensiones desde Chrome Web Store (ID o URL), .crx, .zip, URL directa o carpeta desempaquetada; ejecuta content scripts y popup con un puente chrome.* básico. Los service workers y APIs de red no se ejecutan (se indica por extensión).",
        "panel:extensions",
        "Gestionar",
        None,
        true,
        "Implementada"
    ),
];

/// Campos de `Settings` que hacen de interruptor para una micro-función.
pub fn setting_key(id: &str) -> Option<&'static str> {
    match id {
        "tab_animations" => Some("tab_animations"),
        "ad_block" => Some("ad_block"),
        "tracker_block" => Some("tracker_block"),
        "dnt_gpc" => Some("dnt"),
        "https_only" => Some("https_only"),
        "clear_on_exit" => Some("clear_on_exit"),
        _ => None,
    }
}

pub fn find(id: &str) -> Option<&'static MicroDef> {
    CATALOG.iter().find(|m| m.id == id)
}

/// Valor actual del interruptor (solo tiene sentido si `setting` es Some).
pub fn enabled(settings: &Settings, def: &MicroDef) -> bool {
    match def.setting {
        Some("tab_animations") => settings.tab_animations,
        Some("ad_block") => settings.ad_block,
        Some("tracker_block") => settings.tracker_block,
        Some("dnt") => settings.dnt,
        Some("https_only") => settings.https_only,
        Some("clear_on_exit") => settings.clear_on_exit,
        _ => settings.micro.get(def.id).copied().unwrap_or(def.default_on),
    }
}

/// Catálogo serializado para la interfaz, con el estado actual de cada interruptor.
pub fn catalog_json(settings: &Settings) -> Value {
    let mut counts: std::collections::BTreeMap<&str, u32> = std::collections::BTreeMap::new();
    let items: Vec<Value> = CATALOG
        .iter()
        .enumerate()
        .map(|(i, m)| {
            *counts.entry(m.category).or_insert(0) += 1;
            json!({
                "n": i + 1,
                "id": m.id,
                "name": m.name,
                "category": m.category,
                "description": m.description,
                "action": m.action,
                "action_label": m.action_label,
                "toggle": m.setting.is_some(),
                "enabled": enabled(settings, m),
                "status": m.status,
            })
        })
        .collect();
    json!({
        "total": CATALOG.len(),
        "implemented": CATALOG.iter().filter(|m| m.status == "Implementada").count(),
        "categories": counts,
        "items": items,
    })
}

/// Aplica el cambio de una micro-función con interruptor sobre `Settings`.
/// Devuelve `Ok((campo, valor))` con el ajuste que debe persistirse.
pub fn apply_toggle(settings: &mut Settings, id: &str, value: bool) -> Result<(&'static str, Value), String> {
    let Some(def) = find(id) else {
        return Err(format!("Micro-función desconocida: {id}"));
    };
    let Some(key) = def.setting.or_else(|| setting_key(id)) else {
        return Err("Esta micro-función no tiene interruptor: usa su botón de acción.".into());
    };
    Ok(match key {
        "tab_animations" => {
            settings.tab_animations = value;
            ("tab_animations", json!(value))
        }
        "ad_block" => {
            settings.ad_block = value;
            ("ad_block", json!(value))
        }
        "tracker_block" => {
            settings.tracker_block = value;
            ("tracker_block", json!(value))
        }
        "dnt" => {
            settings.dnt = value;
            settings.gpc = value;
            ("dnt", json!(value))
        }
        "https_only" => {
            settings.https_only = value;
            ("https_only", json!(value))
        }
        "clear_on_exit" => {
            settings.clear_on_exit = value;
            ("clear_on_exit", json!(value))
        }
        other => return Err(format!("Campo sin interruptor: {other}")),
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn catalog_lists_useful_functions_by_category() {
        assert_eq!(CATALOG.len(), 21);
        let mut ids: Vec<&str> = CATALOG.iter().map(|m| m.id).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), 21);
        let mut cats: std::collections::BTreeMap<&str, u32> = std::collections::BTreeMap::new();
        for m in CATALOG {
            *cats.entry(m.category).or_insert(0) += 1;
            assert_eq!(m.status, "Implementada");
            assert!(!m.name.is_empty() && !m.description.is_empty());
        }
        assert_eq!(cats.get("Sonido"), Some(&1));
        assert_eq!(cats.get("Pestañas"), Some(&10));
        assert_eq!(cats.get("Privacidad"), Some(&10));
        // Las funciones de bienestar retiradas en 0.4.0 ya no están en el catálogo.
        assert!(find("soundscapes").is_some());
        for removed in ["break_reminder", "breath_guide", "head_cleanse", "binaural_beats", "light_mute", "noise_mute", "eye_support", "bonsai_calm", "focus_mode"] {
            assert!(find(removed).is_none(), "{}", removed);
        }
    }

    #[test]
    fn every_toggleable_function_maps_to_a_setting() {
        let mut s = Settings::default();
        for m in CATALOG {
            if m.setting.is_some() {
                let before = enabled(&s, m);
                let (_, _val) = apply_toggle(&mut s, m.id, !before).expect("toggle");
                let after = enabled(&s, m);
                assert_ne!(before, after, "{} no cambió", m.id);
                let catalog = catalog_json(&s);
                assert_eq!(catalog["items"].as_array().unwrap().len(), CATALOG.len());
                // Restaura el valor original.
                apply_toggle(&mut s, m.id, before).expect("restore");
            } else {
                assert!(apply_toggle(&mut s, m.id, true).is_err(), "{} no debería tener interruptor", m.id);
            }
        }
    }

    #[test]
    fn dnt_toggle_also_updates_gpc() {
        let mut s = Settings::default();
        assert!(s.dnt && s.gpc);
        apply_toggle(&mut s, "dnt_gpc", false).unwrap();
        assert!(!s.dnt && !s.gpc);
        apply_toggle(&mut s, "dnt_gpc", true).unwrap();
        assert!(s.dnt && s.gpc);
    }
}
