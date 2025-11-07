// src/pages/Login.jsx
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useLogin, useWhoami } from '../hooks/useAuth';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuthStore } from '../store/authStore';

export default function Login() {
  const { register, handleSubmit, formState: { errors } } = useForm();
  const login = useLogin();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from?.pathname || '/';
  const [alert, setAlert] = useState(null);
  const whoami = useAuthStore((s) => s.whoami);

  // if already logged in, redirect
  useEffect(() => {
    if (whoami) navigate(from, { replace: true });
  }, [whoami, navigate, from]);

  const onSubmit = async (data) => {
    setAlert(null);
    try {
      const res = await login.mutateAsync({
        username: data.username,
        password: data.password,
      });
      setAlert({ type: 'success', text: 'Logged in successfully' });
      // redirect to original page or home
      navigate(from, { replace: true });
    } catch (err) {
      console.error(err);
      const msg = err?.response?.data?.message || err.message || 'Login failed';
      setAlert({ type: 'danger', text: msg });
    }
  };

  return (
    <div className="d-flex justify-content-center">
      <div className="card w-100" style={{ maxWidth: 420 }}>
        <div className="card-body">
          <h5 className="card-title">Login</h5>

          {alert && (
            <div className={`alert alert-${alert.type}`} role="alert">
              {alert.text}
            </div>
          )}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-3">
              <label className="form-label">Username</label>
              <input
                {...register('username', { required: 'Username required' })}
                className={`form-control ${errors.username ? 'is-invalid' : ''}`}
                placeholder="username"
              />
              <div className="invalid-feedback">{errors.username?.message}</div>
            </div>

            <div className="mb-3">
              <label className="form-label">Password</label>
              <input
                type="password"
                {...register('password', { required: 'Password required' })}
                className={`form-control ${errors.password ? 'is-invalid' : ''}`}
                placeholder="password"
              />
              <div className="invalid-feedback">{errors.password?.message}</div>
            </div>

            <div className="d-grid">
              <button type="submit" className="btn btn-primary" disabled={login.isLoading}>
                {login.isLoading ? 'Signing in...' : 'Sign in'}
              </button>
            </div>
          </form>

          <hr />
          <div className="text-center">
            <small className="text-muted">Don't have an account? <a href="/register">Register</a></small>
          </div>
        </div>
      </div>
    </div>
  );
}
