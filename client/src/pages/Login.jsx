import { Link } from 'react-router-dom';

export default function Login() {
  return (
    <section className="placeholder">
      <h1>Login</h1>
      <p>The sign-in page will be added in a later task.</p>
      <p><Link to="/register">Create an account</Link></p>
    </section>
  );
}
