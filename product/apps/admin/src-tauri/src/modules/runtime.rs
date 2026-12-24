use wasmtime::{Config, Engine, Instance, Memory, Module, Store};
use crate::modules::module_api::ModuleError;

/// Manages the Wasmtime engine and isolated module instantiation.
pub struct ModuleRuntime {
    engine: Engine,
}

impl ModuleRuntime {
    pub fn new() -> Self {
        let mut config = Config::new();
        
        // ADR-024: Module isolation and limits
        // We disable multi-memory for v1 to keep the attack surface minimal.
        config.wasm_multi_memory(false);
        config.memory_init_cow(false);
        
        let engine = Engine::new(&config).expect("Failed to create Wasmtime engine");
        Self { engine }
    }

    /// Instantiates a WASM module from raw bytes.
    /// Returns the Store, Instance, and default Memory for future host function binding.
    pub fn instantiate(
        &self,
        wasm_bytes: &[u8],
    ) -> Result<(Store<()>, Instance, Memory), ModuleError> {
        let module = Module::new(&self.engine, wasm_bytes)
            .map_err(|e| ModuleError::Trap(e.to_string()))?;
        
        let mut store = Store::new(&self.engine, ());
        
        let instance = Instance::new(&mut store, &module, &[])
            .map_err(|e| ModuleError::Trap(e.to_string()))?;
        
        let memory = instance.get_memory(&mut store, "memory")
            .ok_or_else(|| ModuleError::Trap("Module does not export 'memory'".to_string()))?;

        Ok((store, instance, memory))
    }
}