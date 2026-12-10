import { useQuery } from '@tanstack/react-query'
import { api } from '../api'
import type { GuideChild, GuideEra } from '../types'

function groupChildren(children: GuideChild[]) {
  const unlabeled: GuideChild[] = []
  const groups: { label: string; children: GuideChild[] }[] = []
  const byLabel = new Map<string, GuideChild[]>()
  for (const child of children) {
    if (!child.groupLabel) {
      unlabeled.push(child)
      continue
    }
    const existing = byLabel.get(child.groupLabel)
    if (existing) {
      existing.push(child)
      continue
    }
    const next = [child]
    byLabel.set(child.groupLabel, next)
    groups.push({ label: child.groupLabel, children: next })
  }
  return { unlabeled, groups }
}

function ChartLink({
  slug,
  year,
  label,
  onOpenChart,
}: {
  slug: string
  year: number
  label: string
  onOpenChart: (genre: string, year: number) => void
}) {
  return (
    <button
      type="button"
      className="mt-2 text-sm text-ivory underline decoration-white/30 underline-offset-2 hover:decoration-gold"
      onClick={() => onOpenChart(slug, year)}
    >
      {label}
    </button>
  )
}

function ChildList({
  children,
  year,
  onOpenGuide,
  onOpenChart,
}: {
  children: GuideChild[]
  year: number
  onOpenGuide: (slug: string) => void
  onOpenChart: (genre: string, year: number) => void
}) {
  if (children.length === 0) return null
  return (
    <ul className="mt-3 space-y-4">
      {children.map((child) => (
        <li key={child.slug}>
          <button
            type="button"
            className="font-serif text-xl text-ivory underline decoration-white/20 underline-offset-4 hover:decoration-gold"
            onClick={() => onOpenGuide(child.slug)}
          >
            {child.name}
          </button>
          {child.originYear ? <span className="ml-2 text-xs text-stone-400">from {child.originYear}</span> : null}
          {child.summary ? <p className="mt-1 text-sm leading-relaxed text-stone-200">{child.summary}</p> : null}
          {child.guideOnly ? null : (
            <ChartLink slug={child.slug} year={year} label="Open the charts" onOpenChart={onOpenChart} />
          )}
        </li>
      ))}
    </ul>
  )
}

function EraList({
  eras,
  onOpenChart,
}: {
  eras: GuideEra[]
  onOpenChart: (genre: string, year: number) => void
}) {
  if (eras.length === 0) return null
  return (
    <>
      <h3 className="mt-8 font-serif text-2xl text-ivory">Timeline</h3>
      <ol className="mt-4 border-l border-gold/40">
        {eras.map((era) => (
          <li key={era.years} className="relative pb-7 pl-6 last:pb-0">
            <span className="absolute -left-[5px] top-1.5 h-2.5 w-2.5 rounded-full bg-gold" aria-hidden="true" />
            <p className="text-xs uppercase tracking-[0.16em] text-gold">{era.years}</p>
            <p className="mt-1 text-sm leading-relaxed text-stone-200">{era.text}</p>
            {era.openGenreSlug && era.openYear != null ? (
              <ChartLink
                slug={era.openGenreSlug}
                year={era.openYear}
                label={`Show ${era.openYear}`}
                onOpenChart={onOpenChart}
              />
            ) : null}
          </li>
        ))}
      </ol>
    </>
  )
}

export function GenrePage({
  slug,
  year,
  onOpenGuide,
  onOpenChart,
}: {
  slug: string | null
  year: number
  onOpenGuide: (slug: string | null) => void
  onOpenChart: (genre: string, year: number) => void
}) {
  const index = useQuery({
    queryKey: ['genre-guide'],
    queryFn: api.genreGuide,
    enabled: slug == null,
  })
  const page = useQuery({
    queryKey: ['genre-guide', slug],
    queryFn: () => api.genrePage(slug!),
    enabled: slug != null,
  })

  const loading = slug == null ? index.isLoading : page.isLoading
  const failed = slug == null ? index.isError : page.isError
  const error = (slug == null ? index.error : page.error) as Error | null

  return (
    <main className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-24 sm:px-5">
      <article className="panel-glass mx-auto max-w-3xl rounded-3xl border border-white/15 p-5 sm:p-8">
        {loading ? <p className="text-stone-300">Loading…</p> : null}
        {failed ? <p className="text-rose-200" role="alert">{error?.message || 'Could not load this page.'}</p> : null}
        {slug == null && index.data ? (
          <>
            <p className="text-xs uppercase tracking-[0.2em] text-gold">Guide</p>
            <h2 id="guide-heading" className="mt-2 font-serif text-4xl text-ivory">Genres</h2>
            <p className="mt-4 max-w-2xl text-sm leading-relaxed text-stone-200">
              Each family has a short description and a timeline. The bar above stays the genres that have year-by-year charts.
            </p>
            <ul className="mt-6 divide-y divide-white/10">
              {index.data.genres.map((genre) => (
                <li key={genre.slug}>
                  <button
                    type="button"
                    className="flex w-full items-baseline justify-between gap-3 py-3 text-left"
                    onClick={() => onOpenGuide(genre.slug)}
                  >
                    <span className="font-serif text-2xl text-ivory">{genre.name}</span>
                    {genre.guideOnly ? null : (
                      <span className="text-xs uppercase tracking-[0.16em] text-gold">Charts</span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          </>
        ) : null}
        {slug != null && page.data ? <GenreArticle guide={page.data} year={year} onOpenGuide={onOpenGuide} onOpenChart={onOpenChart} /> : null}
      </article>
    </main>
  )
}

function GenreArticle({
  guide,
  year,
  onOpenGuide,
  onOpenChart,
}: {
  guide: Awaited<ReturnType<typeof api.genrePage>>
  year: number
  onOpenGuide: (slug: string | null) => void
  onOpenChart: (genre: string, year: number) => void
}) {
  const { unlabeled, groups } = groupChildren(guide.children)
  return (
    <>
      <p className="text-xs uppercase tracking-[0.2em] text-gold">
        <button type="button" className="hover:text-ivory" onClick={() => onOpenGuide(null)}>
          Genres
        </button>
        {guide.parent ? (
          <>
            <span className="px-2 text-stone-500" aria-hidden="true">/</span>
            <button type="button" className="hover:text-ivory" onClick={() => onOpenGuide(guide.parent!.slug)}>
              {guide.parent.name}
            </button>
          </>
        ) : null}
      </p>
      <h2 id="guide-heading" className="mt-2 font-serif text-4xl text-ivory">{guide.name}</h2>
      {guide.aliases.length > 0 ? (
        <p className="mt-2 text-sm text-stone-400">Also called {guide.aliases.join(', ')}</p>
      ) : null}
      {guide.summary ? (
        <p className="mt-4 max-w-2xl text-sm leading-relaxed text-stone-200">{guide.summary}</p>
      ) : null}
      {guide.guideOnly ? null : (
        <ChartLink slug={guide.slug} year={year} label="Open the charts" onOpenChart={onOpenChart} />
      )}
      <EraList eras={guide.eras} onOpenChart={onOpenChart} />
      {guide.children.length > 0 ? (
        <>
          <h3 className="mt-8 font-serif text-2xl text-ivory">In this family</h3>
          {unlabeled.length > 0 ? (
            <ChildList children={unlabeled} year={year} onOpenGuide={onOpenGuide} onOpenChart={onOpenChart} />
          ) : null}
          {groups.map((group) => (
            <section key={group.label} className="mt-6">
              <h4 className="text-xs uppercase tracking-[0.16em] text-gold">{group.label}</h4>
              <ChildList children={group.children} year={year} onOpenGuide={onOpenGuide} onOpenChart={onOpenChart} />
            </section>
          ))}
        </>
      ) : null}
      {guide.related.length > 0 ? (
        <>
          <h3 className="mt-8 font-serif text-2xl text-ivory">Also filed here</h3>
          <ChildList children={guide.related} year={year} onOpenGuide={onOpenGuide} onOpenChart={onOpenChart} />
        </>
      ) : null}
      {guide.alsoUnder.length > 0 ? (
        <>
          <h3 className="mt-8 font-serif text-2xl text-ivory">Also filed under</h3>
          <ul className="mt-3 space-y-2">
            {guide.alsoUnder.map((genre) => (
              <li key={genre.slug}>
                <button
                  type="button"
                  className="font-serif text-xl text-ivory underline decoration-white/20 underline-offset-4 hover:decoration-gold"
                  onClick={() => onOpenGuide(genre.slug)}
                >
                  {genre.name}
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </>
  )
}
