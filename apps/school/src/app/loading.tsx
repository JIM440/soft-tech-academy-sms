export default function Loading() {
  return <main className="system-skeleton-screen" role="status" aria-label="Loading SoftTech Academy workspace"><header><i className="loading-skeleton"/><i className="loading-skeleton"/></header><section className="loading-skeleton-grid">{Array.from({ length: 4 }, (_, index) => <i className="loading-skeleton loading-skeleton-card" key={index}/>)}</section><section className="loading-skeleton-workspace"><i className="loading-skeleton"/><i className="loading-skeleton"/></section></main>;
}
