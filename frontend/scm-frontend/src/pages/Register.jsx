// src/pages/Register.jsx
import React, { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useRegister } from '../hooks/useAuth';
import { useNavigate } from 'react-router-dom';

export default function Register() {
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isSubmitted },
    setFocus,
  } = useForm({
    defaultValues: { role: 'manufacturer' },
  });

  const registerMut = useRegister();
  const navigate = useNavigate();
  const [alert, setAlert] = useState(null);

  // When the form is submitted and there are validation errors, focus the first one.
  useEffect(() => {
    if (isSubmitted) {
      if (errors.username) setFocus('username');
      else if (errors.email) setFocus('email');
      else if (errors.password) setFocus('password');
    }
  }, [isSubmitted, errors, setFocus]);

  const onSubmit = async (data) => {
    setAlert(null);
    try {
      // backend expects username, email, password, role
      await registerMut.mutateAsync({
        username: data.username,
        email: data.email,
        password: data.password,
        role: data.role,
      });

      setAlert({ type: 'success', text: 'Registered successfully. Redirecting to login...' });

      setTimeout(() => navigate('/login'), 1200);
    } catch (err) {
      console.error(err);
      const msg = err?.response?.data?.message || err.message || 'Registration failed';
      setAlert({ type: 'danger', text: msg });
    }
  };

  return (
    <div className="d-flex justify-content-center">
      <div className="card w-100" style={{ maxWidth: 480 }}>
        <div className="card-body">
          <h5 className="card-title">Register</h5>

          {alert && <div className={`alert alert-${alert.type}`}>{alert.text}</div>}

          <form onSubmit={handleSubmit(onSubmit)} noValidate>
            <div className="mb-3">
              <label className="form-label">Username</label>
              <input
                {...register('username', { required: 'Username required' })}
                className={`form-control ${errors.username ? 'is-invalid' : ''}`}
              />
              <div className="invalid-feedback">{errors.username?.message}</div>
            </div>

            <div className="mb-3">
              <label className="form-label">Email</label>
              <input
                type="email"
                {...register('email', {
                  required: 'Email required',
                  // correct regex (no double-escaping)
                  pattern: {
                    value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
                    message: 'Invalid email format',
                  },
                })}
                className={`form-control ${errors.email ? 'is-invalid' : ''}`}
              />
              <div className="invalid-feedback">{errors.email?.message}</div>
            </div>

            <div className="mb-3">
              <label className="form-label">Password</label>
              <input
                type="password"
                {...register('password', {
                  required: 'Password required',
                  minLength: { value: 6, message: 'Minimum 6 characters' },
                })}
                className={`form-control ${errors.password ? 'is-invalid' : ''}`}
              />
              <div className="invalid-feedback">{errors.password?.message}</div>
            </div>

            <div className="mb-3">
              <label className="form-label">Role</label>
              <select {...register('role')} className="form-select">
                <option value="manufacturer">Manufacturer</option>
                <option value="distributor">Distributor</option>
                <option value="retailer">Retailer</option>
              </select>
            </div>

            <div className="d-grid">
              <button className="btn btn-primary" disabled={isSubmitting || registerMut.isLoading}>
                {isSubmitting || registerMut.isLoading ? 'Registering...' : 'Register'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
