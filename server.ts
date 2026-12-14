import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const STORE_ADDRESS = 'No. 10, Oke Street, Ahmadiyah Bus-Stop, Ojokoro LCDA, Lagos State';

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

interface CatalogSummaryItem {
  id: string;
  name: string;
  category: string;
  price: number;
  oldPrice?: number;
  stock: number;
  colors: string[];
  description?: string;
}

interface ChatHistoryEntry {
  role: 'user' | 'assistant';
  text: string;
}

interface CartSummaryPayload {
  itemCount: number;
  subtotal: number;
  items: Array<{
    name: string;
    color: string;
    size: string;
    quantity: number;
    price: number;
  }>;
}

interface SettingsSummaryPayload {
  storeName?: string;
  pickupAddress?: string;
  lagosDeliveryFee?: number;
  interstateDeliveryFee?: number;
  freeDeliveryThreshold?: number;
  bankName?: string;
  bankAccountName?: string;
  bankAccountNumber?: string;
  whatsappNumber?: string;
  contactEmail?: string;
}

function extractResponseText(response: { text?: string }): string {
  return (response.text || '').trim();
}

async function startServer() {
  const app = express();
  const httpServer = http.createServer(app);
  app.use(express.json({ limit: '2mb' }));

  app.post('/api/assistant/chat', async (req: Request, res: Response) => {
    try {
      const body = req.body as {
        message?: unknown;
        history?: unknown;
        catalog?: unknown;
        cartSummary?: unknown;
        settings?: unknown;
      };

      const message = typeof body?.message === 'string' ? body.message.trim().slice(0, 600) : '';
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }

      if (!ai) {
        res.status(503).json({ error: 'Gemini assistant is not configured on this server.' });
        return;
      }

      const rawCatalog = Array.isArray(body?.catalog) ? (body.catalog as CatalogSummaryItem[]) : [];
      const compactCatalog = rawCatalog.slice(0, 80).map((item) => ({
        id: String(item.id || ''),
        name: String(item.name || '').slice(0, 100),
        category: String(item.category || '').slice(0, 60),
        price: Number(item.price) || 0,
        stock: Number(item.stock) || 0,
        colors: Array.isArray(item.colors) ? item.colors.slice(0, 10).map(String) : [],
        description: String(item.description || '').slice(0, 140),
      }));

      const rawHistory = Array.isArray(body?.history) ? (body.history as ChatHistoryEntry[]) : [];
      const recentHistory = rawHistory.slice(-8).map((h) => ({
        role: h.role === 'assistant' ? 'assistant' : 'user',
        text: String(h.text || '').slice(0, 350),
      }));

      const cartSummary = (body?.cartSummary || {
        itemCount: 0,
        subtotal: 0,
        items: [],
      }) as CartSummaryPayload;

      const settings = (body?.settings || {}) as SettingsSummaryPayload;
      const lagosFee = Number(settings.lagosDeliveryFee ?? 3000);
      const interstateFee = Number(settings.interstateDeliveryFee ?? 5500);
      const freeThreshold = Number(settings.freeDeliveryThreshold ?? 200000);

      const systemInstruction = [
        `You are Omotuns, the warm, helpful, Nigerian-friendly Shopping Assistant for House of Omotuns.`,
        `Speak in friendly, simple English with a polite Nigerian warmth (e.g., "No wahala!", "We've got you covered!"). Keep replies short, clear, and helpful (2–4 sentences max unless explaining a list).`,
        `IMPORTANT STORE FACTS (always use these exact facts):`,
        `- Store Address / Pickup Location: ${STORE_ADDRESS}. Store pickup is FREE (₦0), Mon–Sat 10am–5pm.`,
        `- Delivery: Lagos / Ifo / Sango delivery is ₦${lagosFee.toLocaleString('en-NG')} (1–2 business days). Interstate Waybill is ₦${interstateFee.toLocaleString('en-NG')} + ₦500 park fee (2–4 business days). Delivery is FREE on orders above ₦${freeThreshold.toLocaleString('en-NG')}.`,
        `- Payment: Bank Transfer ONLY (${settings.bankName || 'MONIEPOINT'} | ${settings.bankAccountName || 'OMOTUNS BEAUTY WORLD'} | ${settings.bankAccountNumber || '5362806791'}). Customer transfers, uploads proof of payment (receipt image or PDF) at checkout, then Admin verifies payment and confirms before processing begins.`,
        `- Contact: Call +234 808 372 3275, WhatsApp ${settings.whatsappNumber || '+234 802 666 4757'}, Email ${settings.contactEmail || 'houseofomotuns@gmail.com'}.`,
        `RULES FOR PRODUCT RECOMMENDATIONS:`,
        `- Only return product IDs in "productIds" that EXACTLY exist in the provided catalog array below. Never invent products or prices.`,
        `- Respect budget constraints accurately (e.g., "under 10k" means price <= 10000).`,
        `- If the customer asks for a product that is NOT in the catalog, politely explain we don't have that exact item right now and suggest up to 4 closest or popular available items from the catalog (or leave productIds empty if the catalog itself is empty).`,
        `- Set "showCartSummary" to true if the customer asks about their bag/cart, total price, or checkout.`,
        `- Set "showCheckoutCta" to true if the customer wants to checkout, pay, or finish their order.`,
      ].join('\n');

      const promptPayload = JSON.stringify({
        customerMessage: message,
        recentConversation: recentHistory,
        customerCart: cartSummary,
        storeCatalog: compactCatalog,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: promptPayload,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Friendly Nigerian-English response to the customer.',
              },
              productIds: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Up to 4 matching product IDs from storeCatalog.',
              },
              showCartSummary: {
                type: Type.BOOLEAN,
                description: 'True when showing the customer their current bag count & total.',
              },
              showCheckoutCta: {
                type: Type.BOOLEAN,
                description: 'True when showing a Go to Checkout button.',
              },
            },
            required: ['reply', 'productIds', 'showCartSummary', 'showCheckoutCta'],
          },
        },
      });

      const rawText = extractResponseText(response);
      if (!rawText) {
        res.status(502).json({ error: 'Empty response from assistant.' });
        return;
      }

      const parsed = JSON.parse(rawText) as {
        reply?: string;
        productIds?: string[];
        showCartSummary?: boolean;
        showCheckoutCta?: boolean;
      };

      const validCatalogIds = new Set(compactCatalog.map((c) => c.id));
      const safeProductIds = Array.isArray(parsed.productIds)
        ? parsed.productIds.filter((id) => validCatalogIds.has(id)).slice(0, 4)
        : [];

      res.json({
        reply: String(parsed.reply || "I'm here to help you shop at House of Omotuns!"),
        productIds: safeProductIds,
        showCartSummary: Boolean(parsed.showCartSummary),
        showCheckoutCta: Boolean(parsed.showCheckoutCta),
      });
    } catch (err) {
      console.error('Omotuns assistant API error:', err);
      res.status(500).json({ error: 'Unable to reach assistant right now.' });
    }
  });

  app.get('/ads.txt', (_req: Request, res: Response) => {
    res.type('text/plain; charset=utf-8');
    res.send('google.com, pub-2215050688687450, DIRECT, f08c47fec0942fa0');
  });

  app.get('/og-image.jpg', (_req: Request, res: Response) => {
    const distOg = path.resolve(__dirname, 'dist', 'og-image.jpg');
    const publicOg = path.resolve(__dirname, 'public', 'og-image.jpg');
    const target = fs.existsSync(distOg) && process.env.NODE_ENV === 'production' ? distOg : publicOg;
    if (!fs.existsSync(target)) {
      res.status(404).end();
      return;
    }
    res.type('image/jpeg').set('Cache-Control', 'public, max-age=86400').sendFile(target);
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        ws: { server: httpServer },
      },
      appType: 'spa',
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`House of Omotuns server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
