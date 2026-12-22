import { db } from "@/lib/db"

/**
 * Detecta y extrae coordenadas de texto o enlaces de Google Maps
 */
export function extractCoordinates(text: string): { latitude: number; longitude: number } | null {
  if (!text) return null
  const qMatch = text.match(/[?&](?:q|ll)=(-?\d+\.\d+),(-?\d+\.\d+)/i)
  if (qMatch) {
    const lat = parseFloat(qMatch[1])
    const lng = parseFloat(qMatch[2])
    if (!isNaN(lat) && !isNaN(lng)) return { latitude: lat, longitude: lng }
  }

  const atMatch = text.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/)
  if (atMatch) {
    const lat = parseFloat(atMatch[1])
    const lng = parseFloat(atMatch[2])
    if (!isNaN(lat) && !isNaN(lng)) return { latitude: lat, longitude: lng }
  }

  const plainMatch = text.match(/(-?\d{1,2}\.\d{4,10})\s*,\s*(-?\d{1,3}\.\d{4,10})/)
  if (plainMatch) {
    const lat = parseFloat(plainMatch[1])
    const lng = parseFloat(plainMatch[2])
    if (!isNaN(lat) && !isNaN(lng)) return { latitude: lat, longitude: lng }
  }

  return null
}

/**
 * Procesa la recepción de una ubicación GPS compartida por un cliente por WhatsApp.
 * Actualiza el pedido activo, guarda el registro en el CRM y responde con la confirmación.
 */
export async function handleIncomingCustomerLocation(params: {
  phone: string
  customerName?: string
  latitude: number
  longitude: number
  addressName?: string
  branchId?: string | null
}): Promise<{ success: boolean; replyText: string; order?: any }> {
  try {
    const cleanPhone = params.phone.trim()
    const rawDigits = cleanPhone.replace(/\D/g, "")
    const national10 = rawDigits.startsWith("57") && rawDigits.length === 12 ? rawDigits.slice(2) : rawDigits

    const mapsUrl = `https://www.google.com/maps?q=${params.latitude},${params.longitude}`

    // 1. Buscar pedido activo del cliente (que aún esté en proceso logístico)
    let targetOrder = await db.order.findFirst({
      where: {
        OR: [
          { customerPhone: cleanPhone },
          { customerPhone: rawDigits },
          { customerPhone: `+${rawDigits}` },
          { customerPhone: national10 },
          { customerPhone: `+57${national10}` },
        ],
        status: { in: ["pendiente", "confirmado", "en_preparacion", "en_camino"] },
      },
      orderBy: { createdAt: "desc" },
      include: {
        branch: { select: { id: true, name: true, phone: true } },
      },
    })

    // Fallback: si no hay en proceso activo, buscar la orden más reciente
    if (!targetOrder) {
      targetOrder = await db.order.findFirst({
        where: {
          OR: [
            { customerPhone: cleanPhone },
            { customerPhone: rawDigits },
            { customerPhone: `+${rawDigits}` },
            { customerPhone: national10 },
            { customerPhone: `+57${national10}` },
          ],
        },
        orderBy: { createdAt: "desc" },
        include: {
          branch: { select: { id: true, name: true, phone: true } },
        },
      })
    }

    // 2. Si encontramos pedido, actualizar con las coordenadas GPS
    if (targetOrder) {
      const existingNotes = targetOrder.deliveryNotes || ""
      const updatedNotes = existingNotes.includes("google.com/maps")
        ? existingNotes
        : existingNotes ? `${existingNotes}\n📍 Ubicación GPS: ${mapsUrl}` : `📍 Ubicación GPS: ${mapsUrl}`

      const updatedAddress =
        !targetOrder.deliveryAddress || targetOrder.deliveryAddress.trim() === ""
          ? (params.addressName || "Ubicación compartida por GPS")
          : targetOrder.deliveryAddress

      targetOrder = await db.order.update({
        where: { id: targetOrder.id },
        data: {
          deliveryLatitude: params.latitude,
          deliveryLongitude: params.longitude,
          deliveryNotes: updatedNotes,
          deliveryAddress: updatedAddress,
        },
        include: {
          branch: { select: { id: true, name: true, phone: true } },
        },
      })
    }

    // 3. Registrar el mensaje en el historial del chat para visualización en CRM
    await db.whatsAppMessage.create({
      data: {
        phone: cleanPhone,
        sender: "client",
        text: `📍 Ubicación GPS compartida: ${mapsUrl}`,
        status: "read",
        branchId: targetOrder?.branchId || params.branchId || null,
        clientId: targetOrder?.clientId || null,
        orderId: targetOrder?.id || null,
        channel: "whatsapp",
      },
    })

    // 4. Construir la respuesta cordial para el cliente
    let replyText = ""
    if (targetOrder) {
      const driverPart = targetOrder.deliveryDriverName
        ? `Tu pedido está asignado a *${targetOrder.deliveryDriverName}*, quien verá la ubicación en el detalle del pedido para llegar directo a tu puerta.`
        : `La guardamos vinculada a tu orden. Apenas asignemos a tu domiciliario, verá la ubicación en el detalle del pedido.`

      replyText = `¡Listo, ${params.customerName || targetOrder.customerName || "estimado cliente"}! 📍🗺️ Hemos recibido tu ubicación en el mapa y la asociamos a tu pedido *#${targetOrder.orderNumber}*.\n\n${driverPart} 🛵💨`
    } else {
      replyText = `¡Muchas gracias, ${params.customerName || "estimado cliente"}! 📍 Recibimos tu ubicación en el mapa. La dejamos guardada como referencia para tus pedidos a domicilio. 😊`
    }

    // 5. Guardar la respuesta del bot en WhatsAppMessage
    await db.whatsAppMessage.create({
      data: {
        phone: cleanPhone,
        sender: "bot",
        text: replyText,
        status: "sent",
        branchId: targetOrder?.branchId || params.branchId || null,
        clientId: targetOrder?.clientId || null,
        orderId: targetOrder?.id || null,
        channel: "whatsapp",
      },
    })

    return {
      success: true,
      replyText,
      order: targetOrder,
    }
  } catch (err) {
    console.error("[handleIncomingCustomerLocation Error]:", err)
    return {
      success: false,
      replyText: "📍 Recibimos tu ubicación. ¡Muchas gracias!",
    }
  }
}
