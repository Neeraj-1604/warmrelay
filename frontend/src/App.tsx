import { useQuery } from "@tanstack/react-query";

const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || "/api").replace(
  /\/+$/,
  "",
);

const statusLabels = {
  pending: "Checking connection…",
  success: "Connected",
  error: "API unavailable",
};

async function getHealth(signal: AbortSignal) {
  const response = await fetch(`${apiBaseUrl}/health`, {
    signal,
    cache: "no-store",
  });

  if (!response.ok) {
    throw new Error("The health endpoint returned an error.");
  }

  const body: unknown = await response.json();

  if (
    typeof body !== "object" ||
    body === null ||
    !("status" in body) ||
    body.status !== "ok"
  ) {
    throw new Error("The health endpoint returned an unexpected response.");
  }

  return body.status;
}

export function App() {
  const health = useQuery({
    queryKey: ["health"],
    queryFn: ({ signal }) => getHealth(signal),
    retry: false,
    networkMode: "always",
  });

  const status = health.isFetching ? "pending" : health.status;

  return (
    <main className="mx-auto max-w-3xl px-6 py-16 sm:py-24">
      <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
        WarmRelay
      </h1>
      <section
        aria-labelledby="api-heading"
        className="mt-8 flex flex-col gap-5 rounded-lg border border-stone-200 bg-white p-6 sm:flex-row sm:items-center sm:justify-between"
      >
        <div>
          <h2 id="api-heading" className="text-lg font-semibold">
            API connection
          </h2>
          <p
            role="status"
            data-state={status}
            className="mt-1 text-sm text-stone-600 data-[state=error]:text-red-700 data-[state=success]:text-green-800"
          >
            {statusLabels[status]}
          </p>
        </div>
        <button
          type="button"
          disabled={health.isFetching}
          onClick={() => void health.refetch()}
          className="w-fit rounded-md border border-stone-300 px-4 py-2 text-sm font-medium hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-stone-700 disabled:opacity-60"
        >
          Check again
        </button>
      </section>
    </main>
  );
}
