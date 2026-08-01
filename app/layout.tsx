import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

const title = "Homie — Find the fit, see the trade-offs";
const description =
  "A grounded conversational rental assistant for exploring synthetic Singapore listings.";

function requestOrigin(headerStore: Awaited<ReturnType<typeof headers>>): string {
  const forwardedHost = headerStore.get("x-forwarded-host");
  const requestHost = forwardedHost ?? headerStore.get("host");
  const safeHost =
    requestHost && !/[\s/\\]/u.test(requestHost)
      ? requestHost
      : "localhost:3000";
  const forwardedProtocol = headerStore.get("x-forwarded-proto");
  const protocol =
    forwardedProtocol === "http" || forwardedProtocol === "https"
      ? forwardedProtocol
      : safeHost.startsWith("localhost") || safeHost.startsWith("127.0.0.1")
        ? "http"
        : "https";

  return `${protocol}://${safeHost}`;
}

export async function generateMetadata(): Promise<Metadata> {
  const headerStore = await headers();
  const imageUrl = new URL("/og.png", requestOrigin(headerStore)).toString();

  return {
    title,
    description,
    openGraph: {
      type: "website",
      title,
      description,
      images: [
        {
          url: imageUrl,
          width: 1731,
          height: 909,
          alt: "Homie — Find the fit. See the trade-offs.",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [imageUrl],
    },
  };
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
