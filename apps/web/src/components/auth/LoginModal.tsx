import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiPost, ApiClientError } from '../../api/client.ts';
import { useAuthStore, type AdminSession } from '../../stores/authStore.ts';

type LoginResponse = {
  data: {
    token: string;
    admin: AdminSession;
  };
};

export function LoginModal() {
  const navigate = useNavigate();
  const open = useAuthStore((s) => s.loginOpen);
  const setLoginOpen = useAuthStore((s) => s.setLoginOpen);
  const setSession = useAuthStore((s) => s.setSession);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  if (!open) return null;

  const onClose = () => {
    if (pending) return;
    setLoginOpen(false);
    setError(null);
    setPassword('');
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setPending(true);
    try {
      const res = await apiPost<LoginResponse>('/auth/login', {
        username: username.trim(),
        password,
      });
      setSession(res.data.token, res.data.admin);
      setPassword('');
      setUsername('');
      setLoginOpen(false);
      navigate('/admin');
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : 'Login failed');
    } finally {
      setPending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-login-title"
      onClick={onClose}
    >
      <form
        onSubmit={(e) => void onSubmit(e)}
        className="w-full max-w-sm rounded-2xl border border-border bg-bg p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="admin-login-title" className="font-display text-xl font-semibold">
          Admin login
        </h2>
        <p className="mt-1 text-sm text-muted">
          Public browsing needs no account. Sign in only to manage catalogue data.
        </p>

        <label className="mt-5 block text-xs font-medium uppercase tracking-wider text-muted">
          Username
          <input
            autoFocus
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            required
            className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
          />
        </label>

        <label className="mt-4 block text-xs font-medium uppercase tracking-wider text-muted">
          Password
          <input
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            className="mt-1.5 w-full rounded-xl border border-border bg-surface px-3 py-2.5 text-sm outline-none focus:border-accent"
          />
        </label>

        {error ? <p className="mt-3 text-sm text-red-600">{error}</p> : null}

        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-xl border border-border px-4 py-2.5 text-sm text-muted hover:text-text"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={pending}
            className="flex-1 rounded-xl bg-accent px-4 py-2.5 text-sm font-semibold text-[#14241c] hover:bg-accent-soft disabled:opacity-50"
          >
            {pending ? 'Signing in…' : 'Sign in'}
          </button>
        </div>
      </form>
    </div>
  );
}
