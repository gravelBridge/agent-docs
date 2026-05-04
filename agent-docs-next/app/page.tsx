import { preloadQuery } from "convex/nextjs"

import { api } from "@/convex/_generated/api"

import { HomePageClient } from "./home-page-client"

export default async function Page() {
  const preloadedDocs = await preloadQuery(api.documents.list)

  return <HomePageClient preloadedDocs={preloadedDocs} />
}
