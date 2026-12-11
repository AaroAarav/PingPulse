import { useParams } from 'react-router-dom';

export default function MonitorDetail() {
  const { id } = useParams();

  return (
    <section className="placeholder">
      <h1>Monitor detail</h1>
      <p>Monitor ID: {id}</p>
      <p>Monitor history and actions will be added in a later task.</p>
    </section>
  );
}
