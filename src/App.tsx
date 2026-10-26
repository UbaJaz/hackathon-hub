import { loadEvents } from './lib/events';

const events = loadEvents();

export default function App() {
  return (
    <main>
      <h1>Hackathon Hub South Africa</h1>
      <ul>
        {events.map((e) => (
          <li key={e.id}>{e.title}</li>
        ))}
      </ul>
    </main>
  );
}
