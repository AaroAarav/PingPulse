import { Link } from 'react-router-dom';

export default function Dashboard() {
  return (
    <section className="placeholder">
      <h1>Dashboard</h1>
      <p>Your monitored services will appear here.</p>
      <p><Link to="/monitors/example">View a monitor placeholder</Link></p>
    </section>
  );
}
