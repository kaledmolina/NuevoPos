import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { db } from "@/lib/db"
import { getDeliveryConfig } from "@/lib/delivery-config"
import { describeBusinessRubro } from "@/lib/whatsapp-agent"
import Storefront, {
  type StorefrontBranch,
  type StorefrontProduct,
} from "@/components/storefront/storefront"

export const dynamic = "force-dynamic"

async function loadStore(slug: string) {
  const rawSlug = decodeURIComponent(slug || "").trim()
  if (!rawSlug) return null

  const tenant = await db.tenant.findFirst({
    where: {
      status: "aprobado",
      OR: [{ slug: rawSlug }, { id: rawSlug }],
    },
    select: {
      id: true,
      name: true,
      slug: true,
      rubro: true,
      ownerPhone: true,
      branches: {
        where: { active: true },
        select: { id: true, name: true, address: true, phone: true, isMain: true },
        orderBy: [{ isMain: "desc" }, { name: "asc" }],
      },
    },
  })

  if (!tenant) return null

  const branchIds = tenant.branches.map((b) => b.id)

  const [products, settings] = await Promise.all([
    branchIds.length > 0
      ? db.product.findMany({
          where: { active: true, branchId: { in: branchIds } },
          select: {
            id: true,
            name: true,
            description: true,
            price: true,
            stock: true,
            unit: true,
            image: true,
            branchId: true,
            category: { select: { name: true } },
          },
          orderBy: [{ name: "asc" }],
        })
      : Promise.resolve([]),
    db.setting.findMany({
      where: { key: { in: ["store_phone", "store_address", "store_name", "currency_symbol"] } },
    }),
  ])

  const settingsMap = new Map(settings.map((s) => [s.key, s.value]))
  const mainBranch = tenant.branches[0] || null
  const deliveryConfig = mainBranch ? await getDeliveryConfig(mainBranch.id) : null

  const storeProducts: StorefrontProduct[] = products.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    price: p.price,
    stock: p.stock,
    unit: p.unit,
    image: p.image,
    branchId: p.branchId,
    categoryName: p.category?.name ?? null,
  }))

  const branches: StorefrontBranch[] = tenant.branches.map((b) => ({
    id: b.id,
    name: b.name,
    address: b.address,
    phone: b.phone,
    isMain: b.isMain,
  }))

  return {
    tenant,
    branches,
    products: storeProducts,
    storePhone: settingsMap.get("store_phone") || mainBranch?.phone || tenant.ownerPhone || "",
    storeAddress: settingsMap.get("store_address") || mainBranch?.address || "",
    deliveryFee: deliveryConfig?.globalFee ?? 0,
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const store = await loadStore(slug).catch(() => null)
  if (!store) return { title: "Catálogo no disponible — OmniPOS" }
  return {
    title: `${store.tenant.name} — Catálogo en línea`,
    description: `Mira el catálogo de ${store.tenant.name} y haz tu pedido en línea.`,
  }
}

export default async function StorePage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const store = await loadStore(slug)
  if (!store) notFound()

  return (
    <Storefront
      business={{
        id: store.tenant.id,
        name: store.tenant.name,
        slug: store.tenant.slug || store.tenant.id,
        rubro: store.tenant.rubro,
        rubroLabel: describeBusinessRubro(store.tenant.rubro),
      }}
      branches={store.branches}
      products={store.products}
      storePhone={store.storePhone}
      storeAddress={store.storeAddress}
      deliveryFee={store.deliveryFee}
    />
  )
}
