import { Link } from 'react-router-dom';

export default function Register() {
  return (
    <section className="placeholder">
      <h1>Register</h1>
      <p>The registration page will be added in a later task.</p>
      <p><Link to="/login">Already have an account? Login</Link></p>
    </section>
  );
}
