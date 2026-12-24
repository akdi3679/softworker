use std::time::Instant;
use wasmtime::{Engine, Linker, Module, Store};

const WAT: &str = r#"(module
  (func (export "add") (param i32 i32) (result i32)
    local.get 0 local.get 1 i32.add))"#;

fn main() {
    let t = Instant::now();
    let engine = Engine::default();
    let engine_ms = t.elapsed().as_secs_f64() * 1000.0;

    let t = Instant::now();
    let module = Module::new(&engine, WAT).unwrap();
    let compile_ms = t.elapsed().as_secs_f64() * 1000.0;
    let linker = Linker::new(&engine);

    let t = Instant::now();
    let mut s = Store::new(&engine, ());
    let i = linker.instantiate(&mut s, &module).unwrap();
    let f = i.get_typed_func::<(i32, i32), i32>(&mut s, "add").unwrap();
    assert_eq!(f.call(&mut s, (2, 3)).unwrap(), 5);
    let cold_ms = t.elapsed().as_secs_f64() * 1000.0;

    let mut times = Vec::with_capacity(1000);
    for _ in 0..1000 {
        let t = Instant::now();
        let mut s = Store::new(&engine, ());
        let i = linker.instantiate(&mut s, &module).unwrap();
        let f = i.get_typed_func::<(i32, i32), i32>(&mut s, "add").unwrap();
        let _ = f.call(&mut s, (1, 1)).unwrap();
        times.push(t.elapsed().as_secs_f64() * 1000.0);
    }
    times.sort_by(|a, b| a.partial_cmp(b).unwrap());
    println!("MEASURE engine {engine_ms:.2} ms | compile {compile_ms:.2} ms | cold instantiate+call {cold_ms:.3} ms");
    println!("MEASURE warm instantiate+call: median {:.3} ms | p95 {:.3} ms (n=1000)", times[500], times[950]);

    if std::env::args().any(|a| a == "--hold") {
        let mut live = Vec::new();
        for _ in 0..100 {
            let mut s = Store::new(&engine, ());
            let i = linker.instantiate(&mut s, &module).unwrap();
            live.push((s, i));
        }
        println!("HOLDING 100 live instances — read wasmtime-spike.exe memory in Task Manager, then press Enter.");
        let mut line = String::new();
        std::io::stdin().read_line(&mut line).unwrap();
        drop(live);
    }
}