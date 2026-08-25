use std::fs;
use std::path::PathBuf;

use base64::{engine::general_purpose::STANDARD, Engine};
use limitless_core::KeyPair;

fn main() {
    let root = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("../..")
        .canonicalize()
        .expect("resolve root");

    let keys_dir = root.join("keys");
    let school_public = root.join("school-app/src-tauri/public.key");

    fs::create_dir_all(&keys_dir).expect("create keys dir");

    let pair = KeyPair::generate();
    let public = pair.verifying_key_bytes();
    let private = pair.signing_key_bytes();

    fs::write(&school_public, public).expect("write school public.key");
    fs::write(keys_dir.join("public.key"), public).expect("write dev public.key");
    fs::write(keys_dir.join("private.key"), private).expect("write dev private.key");
    fs::write(
        keys_dir.join("private.key.b64"),
        STANDARD.encode(private),
    )
    .expect("write private b64");

    println!("Wrote {}", school_public.display());
}
