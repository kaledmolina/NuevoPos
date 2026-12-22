"use client"

import { useMemo, useRef, useState } from "react"
import {
  CheckCircle2,
  Loader2,
  MapPin,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  ShoppingCart,
  Store,
  Trash2,
  Truck,
} from "lucide-react"
import { formatCurrency } from "@/lib/format"

export interface StorefrontProduct {
  id: string
  name: string
  description: string | null
  price: number
  stock: number
  unit: string
  image: string | null
  branchId: string | null
  categoryName: string | null
}

export interface StorefrontBranch {
  id: string
  name: string
  address: string | null
  phone: string | null
  isMain: boolean
}

interface StorefrontProps {
  business: {
    id: string
    name: string
    slug: string
    rubro: string
    rubroLabel: string
  }
  branches: StorefrontBranch[]
  products: StorefrontProduct[]
  storePhone: string
  storeAddress: string
  deliveryFee: number
}

interface CartLine {
  productId: string
  quantity: number
}

interface CreatedOrderInfo {
  orderNumber: string
  total: number
  items: { name: string; quantity: number; subtotal: number }[]
}

export default function Storefront({
  business,
  branches,
  products,
  storePhone,
  storeAddress,
  deliveryFee,
}: StorefrontProps) {
  const mainBranch = branches.find((b) => b.isMain) || branches[0] || null
  const [selectedBranchId, setSelectedBranchId] = useState<string>(mainBranch?.id || "")
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState<string>("all")
  const [cart, setCart] = useState<CartLine[]>([])
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [address, setAddress] = useState("")
  const [notes, setNotes] = useState("")
  const [paymentMethod, setPaymentMethod] = useState<"efectivo" | "transferencia">("efectivo")
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderInfo | null>(null)
  const cartRef = useRef<HTMLDivElement | null>(null)

  const branchProducts = useMemo(
    () =>
      selectedBranchId
        ? products.filter((p) => p.branchId === selectedBranchId)
        : products,
    [products, selectedBranchId]
  )

  const categories = useMemo(() => {
    const names = new Set<string>()
    branchProducts.forEach((p) => names.add(p.categoryName || "Otros"))
    return Array.from(names)
  }, [branchProducts])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return branchProducts.filter((p) => {
      const cat = p.categoryName || "Otros"
      if (category !== "all" && cat !== category) return false
      if (!q) return true
      return (
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q)
      )
    })
  }, [branchProducts, category, search])

  const productsById = useMemo(() => {
    const map = new Map<string, StorefrontProduct>()
    products.forEach((p) => map.set(p.id, p))
    return map
  }, [products])

  const cartItems = useMemo(
    () =>
      cart
        .map((line) => {
          const product = productsById.get(line.productId)
          if (!product) return null
          return {
            ...line,
            product,
            subtotal: product.price * line.quantity,
          }
        })
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [cart, productsById]
  )

  const cartCount = cartItems.reduce((acc, it) => acc + it.quantity, 0)
  const subtotal = cartItems.reduce((acc, it) => acc + it.subtotal, 0)
  const shipping = cartCount > 0 ? deliveryFee : 0
  const total = subtotal + shipping

  const addToCart = (product: StorefrontProduct) => {
    if (product.stock <= 0) return
    setCreatedOrder(null)
    setError(null)
    setCart((prev) => {
      const existing = prev.find((l) => l.productId === product.id)
      if (existing) {
        if (existing.quantity >= product.stock) return prev
        return prev.map((l) =>
          l.productId === product.id ? { ...l, quantity: l.quantity + 1 } : l
        )
      }
      return [...prev, { productId: product.id, quantity: 1 }]
    })
  }

  const setQuantity = (productId: string, quantity: number) => {
    const product = productsById.get(productId)
    if (!product) return
    const max = Math.max(1, product.stock)
    const next = Math.min(Math.max(1, quantity), max)
    setCart((prev) =>
      prev.map((l) => (l.productId === productId ? { ...l, quantity: next } : l))
    )
  }

  const removeFromCart = (productId: string) => {
    setCart((prev) => prev.filter((l) => l.productId !== productId))
  }

  const scrollToCart = () => {
    cartRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting) return
    setError(null)

    if (cartItems.length === 0) {
      setError("Agrega al menos un producto a tu pedido.")
      return
    }
    if (customerName.trim().length < 2) {
      setError("Escribe tu nombre completo.")
      return
    }
    const phoneDigits = customerPhone.replace(/\D/g, "")
    if (phoneDigits.length < 7) {
      setError("Escribe un número de teléfono/WhatsApp válido.")
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch("/api/v1/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          businessId: business.id,
          branchId: selectedBranchId || undefined,
          customerName: customerName.trim(),
          customerPhone: customerPhone.trim(),
          deliveryAddress: address.trim() || undefined,
          deliveryNotes: notes.trim() || undefined,
          paymentMethod,
          deliveryFee: shipping,
          items: cartItems.map((it) => ({
            productId: it.productId,
            quantity: it.quantity,
          })),
        }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.ok) {
        throw new Error(json?.error || "No se pudo registrar el pedido.")
      }
      const order = json?.data?.order
      setCreatedOrder({
        orderNumber: order?.orderNumber || "",
        total: Number(order?.total ?? total),
        items: cartItems.map((it) => ({
          name: it.product.name,
          quantity: it.quantity,
          subtotal: it.subtotal,
        })),
      })
      setCart([])
      setNotes("")
    } catch (err) {
      setError((err as Error).message || "No se pudo registrar el pedido.")
    } finally {
      setSubmitting(false)
    }
  }

  const whatsappDigits = storePhone.replace(/\D/g, "")
  const whatsappLink = selfWhatsAppLink(whatsappDigits, createdOrder, business.name)
  const whatsappInterestLink = cartWhatsAppLink(
    whatsappDigits,
    cartItems.map((it) => ({
      name: it.product.name,
      quantity: it.quantity,
      subtotal: it.subtotal,
    })),
    total
  )

  return (
    <div className="min-h-screen bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-zinc-100">
      {/* Encabezado */}
      <header className="border-b border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900">
        <div className="mx-auto max-w-6xl px-4 py-5 sm:py-6 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex items-start gap-3 min-w-0">
              <div className="h-11 w-11 shrink-0 rounded-2xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 flex items-center justify-center">
                <Store className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-xl sm:text-2xl font-black tracking-tight truncate">
                  {business.name}
                </h1>
                <p className="text-xs sm:text-sm text-zinc-500 dark:text-zinc-400">
                  Catálogo en línea · {business.rubroLabel}
                </p>
              </div>
            </div>
            <div className="flex flex-col items-start sm:items-end gap-1 text-xs text-zinc-500 dark:text-zinc-400">
              {(storeAddress || mainBranch?.address) && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 shrink-0" />
                  {storeAddress || mainBranch?.address}
                </span>
              )}
              {storePhone && (
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5 shrink-0" />
                  {storePhone}
                </span>
              )}
            </div>
          </div>

          {branches.length > 1 && (
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="store-branch" className="font-semibold text-zinc-600 dark:text-zinc-400">
                Sede:
              </label>
              <select
                id="store-branch"
                value={selectedBranchId}
                onChange={(e) => {
                  setSelectedBranchId(e.target.value)
                  setCategory("all")
                }}
                className="h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-900 px-2.5 text-xs font-medium"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6 sm:py-8 grid grid-cols-1 lg:grid-cols-[1fr_360px] gap-6 items-start">
        {/* Catálogo */}
        <section className="space-y-4 min-w-0">
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar producto por nombre o descripción…"
                className="w-full h-10 rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 pl-9 pr-3 text-sm outline-none focus:ring-2 focus:ring-zinc-900/20 dark:focus:ring-white/20"
              />
            </div>
          </div>

          {categories.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setCategory("all")}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                  category === "all"
                    ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900 dark:border-white"
                    : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700"
                }`}
              >
                Todos
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
                    category === cat
                      ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900 dark:border-white"
                      : "bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-300 hover:border-zinc-300 dark:hover:border-zinc-700"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {filteredProducts.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 p-10 text-center space-y-2">
              <ShoppingBag className="h-8 w-8 text-zinc-300 dark:text-zinc-700 mx-auto" />
              <p className="text-sm font-semibold">
                {branchProducts.length === 0
                  ? "Esta tienda aún no tiene productos publicados."
                  : "No encontramos productos con esa búsqueda."}
              </p>
              {branchProducts.length > 0 && (
                <p className="text-xs text-zinc-500 dark:text-zinc-400">
                  Prueba con otra palabra o cambia de categoría.
                </p>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {filteredProducts.map((product) => {
                const qty = cart.find((l) => l.productId === product.id)?.quantity || 0
                const outOfStock = product.stock <= 0
                return (
                  <article
                    key={product.id}
                    className="rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-4 flex gap-3.5 shadow-xs"
                  >
                    <div className="h-20 w-20 shrink-0 rounded-xl overflow-hidden bg-zinc-100 dark:bg-zinc-800 flex items-center justify-center">
                      {product.image ? (
                        <img
                          src={product.image}
                          alt={product.name}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <ShoppingBag className="h-7 w-7 text-zinc-400 dark:text-zinc-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-bold leading-snug">{product.name}</h3>
                        <span className="text-sm font-black whitespace-nowrap">
                          {formatCurrency(product.price)}
                        </span>
                      </div>
                      {product.categoryName && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-zinc-400 mt-0.5">
                          {product.categoryName}
                        </span>
                      )}
                      {product.description && (
                        <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed mt-1 line-clamp-2">
                          {product.description}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center justify-between gap-2">
                        <span
                          className={`text-[11px] font-semibold ${
                            outOfStock
                              ? "text-rose-600 dark:text-rose-400"
                              : "text-emerald-600 dark:text-emerald-400"
                          }`}
                        >
                          {outOfStock ? "Agotado" : `Disponible: ${product.stock} ${product.unit}`}
                        </span>
                        {qty > 0 ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setQuantity(product.id, qty - 1)}
                              className="h-7 w-7 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                              aria-label={`Quitar una unidad de ${product.name}`}
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-6 text-center text-xs font-bold">{qty}</span>
                            <button
                              type="button"
                              onClick={() => setQuantity(product.id, qty + 1)}
                              disabled={qty >= product.stock}
                              className="h-7 w-7 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                              aria-label={`Agregar una unidad de ${product.name}`}
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => addToCart(product)}
                            disabled={outOfStock}
                            className="h-8 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-xs font-bold disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                          >
                            Agregar
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </section>

        {/* Pedido / Checkout */}
        <aside
          id="mi-pedido"
          ref={cartRef}
          className="lg:sticky lg:top-6 rounded-2xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 shadow-sm overflow-hidden scroll-mt-4"
        >
          <div className="px-4 py-3.5 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between">
            <h2 className="text-sm font-bold flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Mi pedido
            </h2>
            <span className="text-xs font-semibold text-zinc-500 dark:text-zinc-400">
              {cartCount} {cartCount === 1 ? "artículo" : "artículos"}
            </span>
          </div>

          {createdOrder ? (
            <div className="p-4 space-y-3">
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30 p-3">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-900 dark:text-emerald-200">
                    ¡Pedido registrado!
                  </p>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300">
                    Número de orden:{" "}
                    <strong className="font-mono">{createdOrder.orderNumber}</strong>
                  </p>
                  <p className="text-xs text-emerald-800 dark:text-emerald-300">
                    Total: <strong>{formatCurrency(createdOrder.total)}</strong>
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                {createdOrder.items.map((it, idx) => (
                  <div key={idx} className="flex justify-between text-xs">
                    <span className="text-zinc-600 dark:text-zinc-300">
                      {it.quantity} × {it.name}
                    </span>
                    <span className="font-semibold">{formatCurrency(it.subtotal)}</span>
                  </div>
                ))}
              </div>

              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                La tienda ya recibió tu pedido y sus productos seleccionados. Se comunicarán contigo
                al número indicado para confirmar entrega y pago.
              </p>

              {whatsappDigits && whatsappLink && (
                <a
                  href={whatsappLink}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full h-10 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="h-4 w-4" />
                  Escribir a la tienda por WhatsApp
                </a>
              )}

              <button
                type="button"
                onClick={() => setCreatedOrder(null)}
                className="w-full h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 text-xs font-semibold hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer"
              >
                Hacer otro pedido
              </button>
            </div>
          ) : cartItems.length === 0 ? (
            <div className="p-6 text-center space-y-2">
              <ShoppingCart className="h-7 w-7 text-zinc-300 dark:text-zinc-700 mx-auto" />
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Tu pedido está vacío. Selecciona productos del catálogo y agrégalos aquí.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="p-4 space-y-4">
              <div className="space-y-2">
                {cartItems.map((it) => (
                  <div
                    key={it.productId}
                    className="rounded-xl border border-zinc-200 dark:border-zinc-800 p-2.5 space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-bold leading-snug">{it.product.name}</p>
                        <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                          {formatCurrency(it.product.price)} c/u
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFromCart(it.productId)}
                        className="text-zinc-400 hover:text-rose-600 cursor-pointer"
                        aria-label={`Quitar ${it.product.name} del pedido`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setQuantity(it.productId, it.quantity - 1)}
                          className="h-7 w-7 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                          aria-label="Disminuir cantidad"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold">{it.quantity}</span>
                        <button
                          type="button"
                          onClick={() => setQuantity(it.productId, it.quantity + 1)}
                          disabled={it.quantity >= it.product.stock}
                          className="h-7 w-7 rounded-lg border border-zinc-200 dark:border-zinc-700 flex items-center justify-center hover:bg-zinc-100 dark:hover:bg-zinc-800 disabled:opacity-40 cursor-pointer"
                          aria-label="Aumentar cantidad"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <span className="text-xs font-bold">{formatCurrency(it.subtotal)}</span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="space-y-2 border-t border-zinc-200 dark:border-zinc-800 pt-3 text-sm">
                <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                  <span>Productos</span>
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatCurrency(subtotal)}
                  </span>
                </div>
                {shipping > 0 && (
                  <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400">
                    <span className="inline-flex items-center gap-1">
                      <Truck className="h-3.5 w-3.5" /> Domicilio (tarifa base)
                    </span>
                    <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                      {formatCurrency(shipping)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between font-black">
                  <span>Total</span>
                  <span>{formatCurrency(total)}</span>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="space-y-1">
                  <label htmlFor="sf-name" className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    Nombre completo *
                  </label>
                  <input
                    id="sf-name"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Ej. María Pérez"
                    className="w-full h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs outline-none focus:ring-2 focus:ring-zinc-900/20 dark:focus:ring-white/20"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sf-phone" className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    Teléfono / WhatsApp *
                  </label>
                  <input
                    id="sf-phone"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Ej. 300 123 4567"
                    inputMode="tel"
                    className="w-full h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs outline-none focus:ring-2 focus:ring-zinc-900/20 dark:focus:ring-white/20"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sf-address" className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    Dirección de entrega
                  </label>
                  <input
                    id="sf-address"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Calle 10 # 5-20, Barrio Centro"
                    className="w-full h-9 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 text-xs outline-none focus:ring-2 focus:ring-zinc-900/20 dark:focus:ring-white/20"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="sf-notes" className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    Notas para la tienda
                  </label>
                  <textarea
                    id="sf-notes"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    rows={2}
                    placeholder="Ej. Sin cebolla, entregar en portería…"
                    className="w-full rounded-xl border border-zinc-200 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs outline-none resize-none focus:ring-2 focus:ring-zinc-900/20 dark:focus:ring-white/20"
                  />
                </div>
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                    Forma de pago
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("efectivo")}
                      className={`h-9 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        paymentMethod === "efectivo"
                          ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900 dark:border-white"
                          : "border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                      }`}
                    >
                      Efectivo
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("transferencia")}
                      className={`h-9 rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                        paymentMethod === "transferencia"
                          ? "bg-zinc-900 text-white border-zinc-900 dark:bg-white dark:text-zinc-900 dark:border-white"
                          : "border-zinc-200 dark:border-zinc-700 hover:bg-zinc-50 dark:hover:bg-zinc-800"
                      }`}
                    >
                      Transferencia
                    </button>
                  </div>
                </div>
              </div>

              {error && (
                <p className="text-[11px] font-semibold text-rose-600 dark:text-rose-400" role="alert">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-xl bg-zinc-900 hover:bg-zinc-800 dark:bg-white dark:hover:bg-zinc-200 text-white dark:text-zinc-900 text-sm font-bold flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Enviando pedido…
                  </>
                ) : (
                  <>
                    <ShoppingBag className="h-4 w-4" />
                    Confirmar pedido
                  </>
                )}
              </button>

              {whatsappInterestLink && (
                <a
                  href={whatsappInterestLink}
                  target="_blank"
                  rel="noreferrer"
                  className="w-full h-10 rounded-xl border-2 border-emerald-600 text-emerald-700 dark:text-emerald-400 dark:border-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-bold flex items-center justify-center gap-2"
                >
                  <MessageCircle className="h-4 w-4" />
                  Pedir por WhatsApp
                </a>
              )}

              <p className="text-[10px] text-zinc-500 dark:text-zinc-400 leading-relaxed">
                Al confirmar, la tienda recibe tu pedido con los productos seleccionados y se
                comunicará contigo por WhatsApp o teléfono para coordinar entrega y pago.
              </p>
            </form>
          )}
        </aside>
      </main>

      {cartCount > 0 && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-20 border-t border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 p-3">
          <button
            type="button"
            onClick={scrollToCart}
            className="w-full h-11 rounded-xl bg-zinc-900 dark:bg-white text-white dark:text-zinc-900 text-sm font-bold flex items-center justify-between px-4 cursor-pointer"
          >
            <span className="inline-flex items-center gap-2">
              <ShoppingCart className="h-4 w-4" />
              Ver mi pedido ({cartCount})
            </span>
            <span>{formatCurrency(total)}</span>
          </button>
        </div>
      )}

      <footer className="border-t border-zinc-200 dark:border-zinc-800 mt-10 py-6 text-center text-[11px] text-zinc-500 dark:text-zinc-400">
        {business.name} · Catálogo en línea con OmniPOS
      </footer>
    </div>
  )
}

function buildCartMessage(
  items: { name: string; quantity: number; subtotal?: number }[],
  total?: number
): string {
  const lines = items.map((it) =>
    it.subtotal !== undefined
      ? `• ${it.quantity} x ${it.name} — ${formatCurrency(it.subtotal)}`
      : `• ${it.quantity} x ${it.name}`
  )
  const totalLine = total !== undefined ? `\nTotal: ${formatCurrency(total)}` : ""
  return `Hola, estoy interesado en los productos:\n${lines.join("\n")}${totalLine}`
}

function cartWhatsAppLink(
  digits: string,
  items: { name: string; quantity: number; subtotal?: number }[],
  total?: number
): string {
  if (!digits || items.length === 0) return ""
  const text = `${buildCartMessage(items, total)}\n\n¿Me ayudan a confirmarlo?`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}

function selfWhatsAppLink(
  digits: string,
  order: CreatedOrderInfo | null,
  businessName: string
): string {
  if (!digits || !order) return ""
  const text = `${buildCartMessage(order.items, order.total)}\n\nPedido #${order.orderNumber} registrado desde el catálogo en línea de ${businessName}.`
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`
}
