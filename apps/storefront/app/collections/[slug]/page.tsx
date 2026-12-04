import { CollectionPage } from "@/features/catalogue/collection-page";
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  return <CollectionPage categorySlug={slug}/>;
}
