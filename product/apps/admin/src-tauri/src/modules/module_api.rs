use thiserror::Error;

/// Errors that can occur during module execution or loading.
#[derive(Debug, Error)]
pub enum ModuleError {
    #[error("Signature invalid or manifest hash mismatch")]
    SignatureInvalid,
    
    #[error("Module memory limit exceeded")]
    MemoryLimitExceeded,
    
    #[error("Wasmtime trap: {0}")]
    Trap(String),
    
    #[error("Module execution timeout")]
    Timeout,
    
    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
    
    #[error("Serialization error: {0}")]
    Serialization(#[from] serde_json::Error),
}

/// Context passed to the module for every command/query.
#[derive(Clone, Debug)]
pub struct ModuleContext {
    pub project_id: String,
    pub module_id: String,
    pub module_version: String,
}

/// The core trait all WASM modules must implement on the host side.
pub trait LabModule: Send + Sync {
    fn module_id(&self) -> &str;
    fn version(&self) -> &str;
    fn manifest_sha256(&self) -> &[u8; 32];
    
    /// Execute a command (mutating state). Returns serialized JSON result.
    fn handle_command(&self, ctx: ModuleContext, cmd: &[u8]) -> Result<Vec<u8>, ModuleError>;
    
    /// Execute a query (read-only). Returns serialized JSON result.
    fn handle_query(&self, ctx: ModuleContext, query: &[u8]) -> Result<Vec<u8>, ModuleError>;
}