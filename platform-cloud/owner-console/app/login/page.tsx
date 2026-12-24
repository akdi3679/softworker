'use client';

import { useState } from 'react';
import { login } from '../../lib/api';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setLoading(true);
    setError('');
    console.log('🔵 [login] tentative...');
    try {
      const res = await login(email, password);
      console.log('🟢 [login] statut:', res.status);
      if (res.ok) {
        console.log('✅ [login] succès, redirection /signups');
        window.location.replace('/signups');
      } else {
        const data = await res.json().catch(() => ({}));
        console.error('❌ [login] échec:', data);
        setError(data.error || 'Identifiants invalides');
      }
    } catch (err) {
      console.error('💥 [login] exception:', err);
      setError('Erreur inattendue');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 py-12 px-4">
      <div className="max-w-md w-full space-y-8">
        <h2 className="text-center text-3xl font-extrabold text-gray-900">Owner Console</h2>
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div className="rounded-md shadow-sm -space-y-px">
            <input id="email" type="email" autoComplete="email" required placeholder="Email"
              className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 rounded-t-md sm:text-sm"
              value={email} onChange={(e) => setEmail(e.target.value)} disabled={loading} />
            <input id="password" type="password" autoComplete="current-password" required placeholder="Mot de passe"
              className="appearance-none rounded-none relative block w-full px-3 py-2 border border-gray-300 rounded-b-md sm:text-sm"
              value={password} onChange={(e) => setPassword(e.target.value)} disabled={loading} />
          </div>
          {error && <div className="rounded-md bg-red-50 p-4 text-sm text-red-800">{error}</div>}
          <button type="submit" disabled={loading}
            className={`w-full py-2 px-4 text-sm font-medium rounded-md text-white bg-indigo-600 hover:bg-indigo-700 ${loading ? 'opacity-50 cursor-not-allowed' : ''}`}>
            {loading ? 'Connexion...' : 'Se connecter'}
          </button>
        </form>
      </div>
    </div>
  );
}