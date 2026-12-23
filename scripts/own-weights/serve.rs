//! One engine for many fights: "sim" or "prepare" and a request on each line of standard input, one line of JSON back.
//! forever-engine reads the game's tables again for every request (0.05 s, more than the fight itself), so tune.py and
//! learn.py, which judge tens of thousands of sets, keep one of these open. Built as an example of the engine:
//! cp serve.rs $ENGINE/examples/ && cargo build --release --example serve   (lvl.py uses it when OW_SERVE names it)
use forever_engine::{contracts::prepared_v2::PreparedV2, prepare_json_with, simulate_prepared, Rules};
use std::io::{self, BufRead, Write};

fn answer(line: &str) -> Result<String, String> {
    let (cmd, request) = line.split_once(' ').ok_or("a command and a request")?;
    let prepared = prepare_json_with(request.as_bytes(), "rust", Rules::Forever)
        .map_err(|_| "not prepared".to_string())?;
    if cmd == "prepare" {
        return serde_json::to_string(&prepared).map_err(|e| e.to_string());
    }
    // (through text, as `sim --request` does: the same input gives the same fight)
    let text = serde_json::to_vec(&prepared).map_err(|e| e.to_string())?;
    let input: PreparedV2 = serde_json::from_slice(&text).map_err(|e| e.to_string())?;
    let report = simulate_prepared(&input).map_err(|e| e.to_string())?;
    serde_json::to_string(&report).map_err(|e| e.to_string())
}

fn main() {
    let (stdin, mut out) = (io::stdin(), io::stdout());
    for line in stdin.lock().lines() {
        let text = match answer(&line.expect("a line")) {
            Ok(text) => text,
            Err(e) => serde_json::json!({ "error": e }).to_string(),
        };
        writeln!(out, "{text}").and_then(|()| out.flush()).expect("written");
    }
}
