import { useState, useEffect, FormEvent } from 'react';
import axios from 'axios';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../App';

const formatWait = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export default function Login() {
  const { user, login } = useAuth();
  const [email, setEmail] = useState('admin@fundacionluzdebenin.org');
  const [password, setPassword] = useState('admin123');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (!lockedUntil) return;
    const tick = () => {
      const left = Math.max(0, Math.ceil((lockedUntil - Date.now()) / 1000));
      setWait(left);
      if (!left) setLockedUntil(0);
    };
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [lockedUntil]);

  if (user) return <Navigate to="/admin/" replace />;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
    } catch (err) {
      const response = axios.isAxiosError(err) ? err.response : undefined;
      if (response?.status === 429 && response.data?.retryAfter) {
        setWait(response.data.retryAfter);
        setLockedUntil(Date.now() + response.data.retryAfter * 1000);
      } else if (response?.status === 401) {
        setError('Credenciales incorrectas. Inténtalo de nuevo.');
      } else {
        setError('No se ha podido iniciar sesión. Inténtalo de nuevo en unos minutos.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-800 to-primary-900 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md p-8">
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 bg-primary-light rounded-2xl mb-4">
            <span className="text-3xl">🌟</span>
          </div>
          <h1 className="text-2xl font-bold text-gray-900">Panel de Administración</h1>
          <p className="text-gray-500 text-sm mt-1">Fundación Luz de Benín</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {(wait > 0 || error) && (
            <div role="alert" className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-lg">
              {wait > 0
                ? 'Demasiados intentos fallidos. Espera a que termine la cuenta atrás para volver a intentarlo.'
                : error}
            </div>
          )}
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Usuario o email</label>
            <input
              type="text"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-800"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Contraseña</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="w-full border border-gray-300 rounded-lg px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-800"
            />
          </div>
          <button
            type="submit"
            disabled={loading || wait > 0}
            className="w-full bg-primary-800 text-white py-2.5 rounded-lg font-medium text-sm hover:bg-primary-900 transition-colors disabled:opacity-50"
          >
            {loading ? 'Iniciando sesión...' : wait > 0 ? `Espera ${formatWait(wait)}` : 'Iniciar sesión'}
          </button>
        </form>
      </div>
    </div>
  );
}
