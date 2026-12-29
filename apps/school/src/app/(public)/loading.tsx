export default function PublicLoading() {
  return <main className="public-page-skeleton" role="status" aria-label="Loading SoftTech Academy website">
    <span className="public-skeleton-block public-skeleton-brand" />
    <section className="public-skeleton-hero"><div><i/><b/><b/><small/><small/><span/></div><i/></section>
    <section className="public-skeleton-cards">{Array.from({ length: 4 }, (_, index) => <i key={index}/>)}</section>
  </main>;
}
