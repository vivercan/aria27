import seleccion from "./seleccion.json";

export type Video = Omit<(typeof seleccion)[number], "about" | "why"> & {
  about?: string;
  why?: string;
};
export const portada = seleccion[0];
export const temas = [
  "IA y agentes",
  "Automatización",
  "Ventas",
  "Transporte",
  "Ciencia",
  "Tecnología",
];
export const iniciales = temas.slice(0, 4);
export const hilo = (id: string) =>
  "https://news.ycombinator.com/item?id=" + encodeURIComponent(id);
export const youtube = (id: string) =>
  "https://www.youtube.com/watch?v=" + encodeURIComponent(id);

const categorias: [RegExp, string][] = [
  [
    /\b(ai|llms?|gpt|agents?|agentic|karpathy|neural)\b|artificial intelligence/i,
    "IA y agentes",
  ],
  [
    /logistic|\b(truck|trucking|freight|warehouse|railway)\b|supply chain|shipping container/i,
    "Transporte",
  ],
  [/\b(sales|selling|crm|marketing|customers?)\b/i, "Ventas"],
  [/automat|robot|machining/i, "Automatización"],
  [
    /physics|quantum|black hole|spacecraft|nasa|mathematic|biolog|astronom/i,
    "Ciencia",
  ],
];

function youtubeId(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^(www\.|m\.)/, "");
    const id =
      host === "youtu.be"
        ? url.pathname.slice(1)
        : host === "youtube.com"
          ? url.searchParams.get("v") ||
            url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1]
          : "";
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

type Hit = {
  objectID: string;
  title: string;
  author: string;
  created_at: string;
  points: number;
  num_comments: number;
  url: string;
};
export async function recientes(domain: string): Promise<Video[]> {
  const end = Math.floor(Date.now() / 1000);
  const params = new URLSearchParams({
    query: domain,
    tags: "story",
    restrictSearchableAttributes: "url",
    numericFilters: `points>2,created_at_i>${end - 90 * 86400},created_at_i<=${end}`,
    hitsPerPage: "75",
    attributesToRetrieve:
      "objectID,title,url,author,points,num_comments,created_at",
  });
  const result = await fetch("https://hn.algolia.com/api/v1/search?" + params, {
    signal: AbortSignal.timeout(12000),
  });
  if (!result.ok) throw new Error("HN no disponible");
  const { hits }: { hits: Hit[] } = await result.json();
  return hits.flatMap((h) => {
    const vid = youtubeId(h.url);
    if (!vid || !h.title || !/^\d+$/.test(h.objectID)) return [];
    const title = h.title.replace(/\s*\[video\]\s*/gi, " ").trim();
    return [
      {
        id: h.objectID,
        vid,
        title,
        author: h.author,
        date: h.created_at.slice(0, 10),
        points: h.points || 0,
        comments: h.num_comments || 0,
        tag: categorias.find(([rx]) => rx.test(title))?.[1] || "Tecnología",
      },
    ];
  });
}

export function catalogo(nuevos: Video[]) {
  const videos = new Map<string, Video>();
  for (const video of [...seleccion, ...nuevos]) {
    const prior = videos.get(video.vid);
    if (!prior || (!prior.about && video.points > prior.points))
      videos.set(video.vid, video);
    else if (prior.id === video.id)
      videos.set(video.vid, {
        ...prior,
        points: video.points,
        comments: video.comments,
      });
  }
  return [...videos.values()];
}
