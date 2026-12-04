export const categories = [
  { slug: "images", name: "Images", color: "#6574d9", description: "Edit, convert and shrink pictures." },
  { slug: "pdf", name: "PDF", color: "#d9605a", description: "Combine, split, organize and convert PDFs." },
  { slug: "data", name: "Data", color: "#8fbf5a", description: "Explore and clean CSV and JSON." },
  { slug: "developer", name: "Developer", color: "#9c88d6", description: "Format, encode, decode and generate." },
  { slug: "text", name: "Text", color: "#d8b640", description: "Count, clean and transform writing." },
  { slug: "design", name: "Design", color: "#d97fab", description: "Colours, gradients and type." },
  { slug: "files", name: "Files", color: "#5fbf92", description: "Inspect and archive files." },
  { slug: "utilities", name: "Utilities", color: "#d98f4e", description: "Converters, calculators and codes." },
  { slug: "business", name: "Business", color: "#4fa7a0", description: "Invoices, receipts and business sums." },
  { slug: "social", name: "Social", color: "#58a9d9", description: "Sizes and limits for social posts." },
  { slug: "security", name: "Security", color: "#8a93a3", description: "Passwords, redaction and privacy." },
  { slug: "video", name: "Video", color: "#c070c9", description: "Compress, cut, convert and caption video." },
  { slug: "audio", name: "Audio", color: "#7c8cff", description: "Edit, clean and transcribe sound." },
  { slug: "career", name: "Career", color: "#c2a176", description: "Resumes and letters." },
] as const;

export type CategorySlug = (typeof categories)[number]["slug"];

export const getCategory = (slug: string) => categories.find((c) => c.slug === slug);
