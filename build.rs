use std::env;
use std::fs;
use std::path::{Path, PathBuf};

fn base64(data: &[u8]) -> String {
    const TABLE: &[u8; 64] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    let mut out = String::with_capacity((data.len() + 2) / 3 * 4);
    for chunk in data.chunks(3) {
        let b0 = chunk[0] as u32;
        let b1 = *chunk.get(1).unwrap_or(&0) as u32;
        let b2 = *chunk.get(2).unwrap_or(&0) as u32;
        let n = (b0 << 16) | (b1 << 8) | b2;
        out.push(TABLE[((n >> 18) & 63) as usize] as char);
        out.push(TABLE[((n >> 12) & 63) as usize] as char);
        if chunk.len() > 1 {
            out.push(TABLE[((n >> 6) & 63) as usize] as char);
        } else {
            out.push('=');
        }
        if chunk.len() > 2 {
            out.push(TABLE[(n & 63) as usize] as char);
        } else {
            out.push('=');
        }
    }
    out
}

fn concat_dir(dir: &Path, ext: &str, fallback: &str) -> String {
    let mut files: Vec<PathBuf> = match fs::read_dir(dir) {
        Ok(entries) => entries
            .filter_map(|e| e.ok().map(|e| e.path()))
            .filter(|p| p.extension().and_then(|e| e.to_str()) == Some(ext))
            .collect(),
        Err(_) => Vec::new(),
    };
    files.sort();
    if files.is_empty() {
        return fallback.to_string();
    }
    let mut out = String::new();
    for file in files {
        if let Ok(text) = fs::read_to_string(&file) {
            out.push_str(&format!("\n/* ---- {} ---- */\n", file.file_name().unwrap().to_string_lossy()));
            out.push_str(&text);
            out.push('\n');
        }
    }
    out
}

fn main() {
    let out_dir = PathBuf::from(env::var("OUT_DIR").expect("OUT_DIR"));
    fs::create_dir_all(&out_dir).expect("create OUT_DIR");

    println!("cargo:rerun-if-changed=ui");
    println!("cargo:rerun-if-changed=assets/fonts");
    println!("cargo:rerun-if-changed=assets/icon.ico");

    // 1. Fonts → CSS with data: URIs so the UI works 100% offline, from a single exe.
    let fonts: [(&str, &str, &str); 3] = [
        ("Sora", "100 900", "Sora-var.woff2"),
        ("Manrope", "200 800", "Manrope-var.woff2"),
        ("JetBrains Mono", "100 800", "JetBrainsMono-var.woff2"),
    ];
    let mut fonts_css = String::new();
    for (family, weights, filename) in fonts {
        let path = Path::new("assets/fonts").join(filename);
        if let Ok(bytes) = fs::read(&path) {
            let encoded = base64(&bytes);
            fonts_css.push_str(&format!(
                "@font-face{{font-family:'{family}';font-style:normal;font-weight:{weights};font-display:swap;src:url(data:font/woff2;base64,{encoded}) format('woff2');}}\n"
            ));
        }
    }
    fs::write(out_dir.join("kaze-fonts.css"), fonts_css).expect("write kaze-fonts.css");

    // 2. CSS and JS bundles (all files in ui/ sorted by name).
    let css = concat_dir(Path::new("ui"), "css", "/* KAZE: sin estilos */");
    let js = concat_dir(Path::new("ui"), "js", "/* KAZE: sin scripts */");
    fs::write(out_dir.join("kaze.css"), css).expect("write kaze.css");
    fs::write(out_dir.join("kaze.js"), js).expect("write kaze.js");

    // 3. Embed the icon and Windows version metadata in kaze.exe.
    if Path::new("assets/icon.ico").exists() {
        let mut res = winresource::WindowsResource::new();
        res.set_icon("assets/icon.ico");
        res.set("ProductName", "KAZE");
        res.set("FileDescription", "KAZE — navegador ligero y sereno");
        res.set("CompanyName", "KAZE contributors");
        res.set("OriginalFilename", "kaze.exe");
        res.set("LegalCopyright", "MIT License · KAZE contributors");
        if let Err(err) = res.compile() {
            println!("cargo:warning=icon embedding skipped: {err}");
        }
    }
}
