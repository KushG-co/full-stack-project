// client/src/pages/Logout.jsx
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';

function Logout() {
  const navigate = useNavigate();
  const { setUser, checkAuthStatus } = useAuth();
  const [status, setStatus] = useState('Logging you out...');

  useEffect(() => {
    const doLogout = async () => {
      try {
        await api.post('/auth/logout');
        // Ensure local state is cleared and auth rechecked
        setUser?.(null);
        await checkAuthStatus?.();
        setStatus('You have been logged out. Redirecting...');
      } catch (e) {
        setStatus('Logout failed, but your session may already be cleared. Redirecting...');
      } finally {
        setTimeout(() => navigate('/'), 800);
      }
    };
    doLogout();
  }, [navigate, setUser, checkAuthStatus]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <p className="text-gray-700">{status}</p>
    </div>
  );
}

export default Logout;


