'use client'

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#F9F7F2] font-sans text-[#1B3A2D] antialiased">
        <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-5 px-6 py-16">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#B84A39]">TripSplit</p>
          <h1 className="text-3xl font-semibold tracking-tight">Something interrupted this page.</h1>
          <p className="text-sm leading-relaxed text-[#4C5E54]">
            Your saved trip records are unaffected. Reload the page to continue.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <button
              type="button"
              onClick={() => reset()}
              className="inline-flex h-11 items-center justify-center rounded-full bg-[#1B3A2D] px-5 text-sm font-semibold text-white hover:opacity-90"
            >
              Reload page
            </button>
            <a
              href="/"
              className="inline-flex h-11 items-center justify-center rounded-full border border-[#1B3A2D]/20 px-5 text-sm font-semibold text-[#1B3A2D] hover:bg-[#1B3A2D]/5"
            >
              Return to TripSplit
            </a>
          </div>
        </main>
      </body>
    </html>
  )
}
