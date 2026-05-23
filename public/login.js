'use strict';
const { useState, useEffect } = React;

const ROLE_PORTALS = {
  admin:    '/admin.html',
  broker:   '/broker.html',
  porter:   '/porter.html',
  customer: '/customer.html',
};
function redirect(role) { window.location.href = ROLE_PORTALS[role] || '/customer.html'; }

function LoginApp() {
  const [mode,     setMode]     = useState('login');
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [pwd,      setPwd]      = useState('');
  const [showPwd,  setShowPwd]  = useState(false);
  const [error,    setError]    = useState('');
  const [loading,  setLoading]  = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    const token = localStorage.getItem('fc_auth_token');
    if (!token) { setChecking(false); return; }
    fetch('/api/auth/me', { headers: { 'x-auth-token': token } })
      .then(r => r.ok ? r.json() : Promise.reject())
      .then(user => redirect(user.role))
      .catch(() => {
        localStorage.removeItem('fc_auth_token');
        localStorage.removeItem('fc_auth_user');
        setChecking(false);
      });
  }, []);

  async function submit() {
    setError('');
    if (!email.trim() || !pwd) { setError('Please fill in all fields.'); return; }
    if (mode === 'signup' && !name.trim()) { setError('Please enter your name.'); return; }
    if (mode === 'signup' && pwd.length < 6) { setError('Password must be at least 6 characters.'); return; }
    setLoading(true);
    try {
      const endpoint = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), email: email.trim(), password: pwd })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Something went wrong.');
      localStorage.setItem('fc_auth_token', data.token);
      localStorage.setItem('fc_auth_user', JSON.stringify(data.user));
      redirect(data.user.role);
    } catch(e) { setError(e.message); setLoading(false); }
  }

  if (checking) return React.createElement('div', {
    style: { minHeight: '100vh', background: '#06070d', display: 'flex', alignItems: 'center', justifyContent: 'center' }
  }, React.createElement('div', { style: { textAlign: 'center' } },
    React.createElement('div', { style: { fontSize: 40, marginBottom: 12 } }, '🚗'),
    React.createElement('div', { style: { color: '#555', fontSize: 12, letterSpacing: 3 } }, 'LOADING…')
  ));

  const INP = {
    width: '100%', background: 'rgba(255,255,255,.05)', border: '1px solid rgba(255,255,255,.1)',
    borderRadius: 10, color: '#fff', padding: '13px 16px', fontSize: 14, outline: 'none',
    boxSizing: 'border-box', transition: 'border .2s', fontFamily: 'inherit'
  };

  return React.createElement('div', {
    style: { minHeight: '100vh', background: '#06070d', display: 'flex', alignItems: 'stretch', flexWrap: 'wrap' }
  },
    // Left panel
    React.createElement('div', {
      style: {
        flex: 1, minWidth: 280,
        background: 'linear-gradient(145deg,#08090e 0%,#0d0f1c 50%,#111425 100%)',
        display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '48px 52px'
      }
    },
      React.createElement('div', null,
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 60 } },
          React.createElement('span', { style: { fontSize: 24 } }, '🚗'),
          React.createElement('span', { style: { fontSize: 11, letterSpacing: 4, color: 'rgba(255,255,255,.35)', textTransform: 'uppercase', fontWeight: 700 } }, 'Fleet Command')
        ),
        React.createElement('h1', {
          style: { fontFamily: 'Georgia,serif', fontSize: 'clamp(28px,3.5vw,46px)', fontWeight: 800, color: '#fff', lineHeight: 1.15, marginBottom: 14 }
        }, 'Luxury Vehicle\nRental Platform'),
        React.createElement('p', {
          style: { color: 'rgba(255,255,255,.3)', fontSize: 14, lineHeight: 1.8, maxWidth: 380, marginTop: 4 }
        }, 'Real-time fleet management, smart bookings, and a full operations suite — all in one place.')
      ),
      React.createElement('div', { style: { display: 'flex', gap: 12, flexWrap: 'wrap' } },
        ...[['🚗','Luxury Fleet','5 premium vehicles'],['📋','Full Tracking','Every rental logged'],['🔑','4 Portals','Admin·Broker·Porter·Client']].map(([ic,t,s]) =>
          React.createElement('div', { key: t, style: { background: 'rgba(255,255,255,.04)', border: '1px solid rgba(255,255,255,.07)', borderRadius: 12, padding: '12px 16px', minWidth: 120 } },
            React.createElement('div', { style: { fontSize: 18, marginBottom: 5 } }, ic),
            React.createElement('div', { style: { color: '#fff', fontWeight: 700, fontSize: 12, marginBottom: 2 } }, t),
            React.createElement('div', { style: { color: 'rgba(255,255,255,.3)', fontSize: 10 } }, s)
          )
        )
      )
    ),
    // Right panel — form
    React.createElement('div', {
      style: { width: 460, flexShrink: 0, minWidth: 300, background: '#0a0b11', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '48px 40px', borderLeft: '1px solid rgba(255,255,255,.06)' }
    },
      React.createElement('div', { style: { width: '100%', maxWidth: 360 } },
        React.createElement('div', { style: { marginBottom: 28 } },
          React.createElement('h2', { style: { color: '#fff', fontSize: 22, fontWeight: 700, fontFamily: 'Georgia,serif', marginBottom: 6 } },
            mode === 'login' ? 'Welcome back' : 'Create account'
          ),
          React.createElement('p', { style: { color: 'rgba(255,255,255,.3)', fontSize: 13, lineHeight: 1.6 } },
            mode === 'login' ? 'Sign in to access your portal.' : 'New accounts start as Customer — admin can upgrade your role.'
          )
        ),
        // Toggle
        React.createElement('div', { style: { display: 'flex', background: 'rgba(255,255,255,.04)', borderRadius: 10, padding: 3, marginBottom: 22 } },
          ...['login','signup'].map(m => React.createElement('button', {
            key: m, onClick: () => { setMode(m); setError(''); },
            style: { flex: 1, padding: '9px', borderRadius: 8, border: 'none', background: mode === m ? 'rgba(255,255,255,.1)' : 'transparent', color: mode === m ? '#fff' : 'rgba(255,255,255,.3)', fontSize: 13, fontWeight: mode === m ? 700 : 400, cursor: 'pointer', fontFamily: 'inherit' }
          }, m === 'login' ? 'Sign In' : 'Sign Up'))
        ),
        // Name (signup)
        mode === 'signup' && React.createElement('input', { type: 'text', placeholder: 'Full Name', value: name, onChange: e => setName(e.target.value), style: { ...INP, marginBottom: 12 } }),
        // Email
        React.createElement('input', { type: 'email', placeholder: 'Email Address', value: email, onChange: e => setEmail(e.target.value), style: { ...INP, marginBottom: 12 } }),
        // Password
        React.createElement('div', { style: { position: 'relative', marginBottom: error ? 10 : 20 } },
          React.createElement('input', {
            type: showPwd ? 'text' : 'password',
            placeholder: mode === 'signup' ? 'Password (min 6 chars)' : 'Password',
            value: pwd, onChange: e => setPwd(e.target.value),
            onKeyDown: e => e.key === 'Enter' && submit(),
            style: { ...INP, paddingRight: 48 }
          }),
          React.createElement('button', {
            onClick: () => setShowPwd(v => !v),
            style: { position: 'absolute', right: 14, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: 'rgba(255,255,255,.3)', fontSize: 14, cursor: 'pointer', padding: 0 }
          }, showPwd ? '🙈' : '👁')
        ),
        // Error
        error && React.createElement('div', {
          style: { background: 'rgba(239,68,68,.1)', border: '1px solid rgba(239,68,68,.3)', borderRadius: 8, padding: '10px 14px', color: '#f87171', fontSize: 12, marginBottom: 16, lineHeight: 1.5 }
        }, error),
        // Submit
        React.createElement('button', {
          onClick: submit, disabled: loading,
          style: { width: '100%', background: loading ? 'rgba(255,255,255,.08)' : 'linear-gradient(135deg,#c8a84b,#a07830)', border: 'none', borderRadius: 10, color: loading ? 'rgba(255,255,255,.3)' : '#000', fontSize: 14, fontWeight: 800, padding: '14px', cursor: loading ? 'default' : 'pointer', fontFamily: 'inherit' }
        }, loading ? '...' : mode === 'login' ? 'Sign In →' : 'Create Account →'),
        // Info
        React.createElement('div', {
          style: { marginTop: 18, padding: '12px 14px', background: 'rgba(255,255,255,.03)', border: '1px solid rgba(255,255,255,.06)', borderRadius: 10 }
        },
          mode === 'signup'
            ? React.createElement('div', { style: { color: 'rgba(255,255,255,.2)', fontSize: 11, lineHeight: 1.8 } },
                React.createElement('div', null, '✓ New accounts default to Customer role'),
                React.createElement('div', null, '✓ Browse and book luxury vehicles'),
                React.createElement('div', null, '✓ Admin can grant you additional access')
              )
            : React.createElement('div', { style: { color: 'rgba(255,255,255,.2)', fontSize: 11, lineHeight: 1.8 } },
                React.createElement('div', null, '🚗 Customer — browse & book'),
                React.createElement('div', null, '🤝 Broker — manage bookings'),
                React.createElement('div', null, '🔑 Porter — delivery jobs'),
                React.createElement('div', null, '👑 Admin — full fleet control')
              )
        )
      )
    )
  );
}

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(React.createElement(LoginApp));
