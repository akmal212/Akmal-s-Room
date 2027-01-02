export default function PrintOffline() {
  return (
    <section className="card">
      <div className="row sp"><h2>Print server</h2><span className="tag r">Offline</span></div>
      <div className="sm mute">The computer at home isn’t answering. Check that it is on and connected to the internet, then try again.</div>
      <a className="btn p w" href="/api/print/open">Try again</a>
    </section>
  );
}
