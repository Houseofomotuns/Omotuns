import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  MessageCircleHeart,
  Mic,
  MicOff,
  Send,
  ShoppingBag,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { BRAND_LOGO_URL, Product } from '../types';
import { buildFallbackAssistantReply } from '../utils/assistantEngine';
import { formatNaira } from '../utils/format';
import {
  getColorVariants,
  getProductTotalStock,
  getVariantAvailableStock,
  getVariantDisplayImage,
  getVariantEffectivePrice,
  hasColorVariants,
} from '../utils/variants';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
  productIds?: string[];
  showCartSummary?: boolean;
  showCheckoutCta?: boolean;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: Event) => void) | null;
  onend: (() => void) | null;
}

const INITIAL_GREETING =
  "Hi! I'm Omotuns, your shopping assistant. Tell me what you're looking for.";

const QUICK_PROMPTS = [
  'Items under ₦10,000',
  'Delivery & store address',
  'How do I pay?',
  'View my cart & checkout',
];

function speakWithFriendlyVoice(text: string): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const synth = window.speechSynthesis;
    synth.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    const voices = synth.getVoices();
    const englishVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('en'));
    const pool = englishVoices.length > 0 ? englishVoices : voices;
    const femaleHint =
      /female|samantha|victoria|karen|moira|tessa|fiona|kate|serena|aria|jenny|zira|susan|hazel|libby|sonia|natasha/i;
    const chosen = pool.find((v) => femaleHint.test(v.name)) || pool[0];
    if (chosen) {
      utterance.voice = chosen;
      utterance.lang = chosen.lang;
    } else {
      utterance.lang = 'en-NG';
    }
    utterance.rate = 0.98;
    utterance.pitch = 1.05;
    synth.speak(utterance);
  } catch {
    // Ignore browser speech synthesis errors
  }
}

export const OmotunsAssistant: React.FC = () => {
  const {
    products,
    cart,
    cartCount,
    cartSubtotal,
    settings,
    addToCart,
    navigate,
    showToast,
  } = useStore();

  const [isOpen, setIsOpen] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [input, setInput] = useState('');
  const [selectedColorsByProduct, setSelectedColorsByProduct] = useState<Record<string, string>>(
    {}
  );
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'omotuns_greeting',
      role: 'assistant',
      text: INITIAL_GREETING,
    },
  ]);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const greetingSpokenRef = useRef(false);

  const visibleProducts = useMemo(() => products.filter((p) => p.isVisible), [products]);

  const productMap = useMemo(() => {
    const map = new Map<string, Product>();
    visibleProducts.forEach((p) => map.set(p.id, p));
    return map;
  }, [visibleProducts]);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isThinking, isOpen]);

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleToggleSpeaker = () => {
    const nextState = !speakerOn;
    setSpeakerOn(nextState);
    if (!nextState) {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      return;
    }
    const lastAssistant = [...messages].reverse().find((m) => m.role === 'assistant');
    if (lastAssistant) {
      speakWithFriendlyVoice(lastAssistant.text);
    }
  };

  const handleOpenChat = () => {
    setIsOpen(true);
    if (speakerOn && !greetingSpokenRef.current) {
      greetingSpokenRef.current = true;
      speakWithFriendlyVoice(INITIAL_GREETING);
    }
  };

  const handleCloseChat = () => {
    setIsOpen(false);
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  };

  const getPreferredColor = useCallback(
    (product: Product): string => {
      const remembered = selectedColorsByProduct[product.id];
      if (remembered && getVariantAvailableStock(product, remembered) > 0) {
        return remembered;
      }
      if (hasColorVariants(product)) {
        const variants = getColorVariants(product);
        const firstInStock = variants.find((v) => getVariantAvailableStock(product, v.name) > 0);
        return firstInStock?.name || variants[0]?.name || '';
      }
      return product.colors?.[0] || 'Default';
    },
    [selectedColorsByProduct]
  );

  const handleQuickAddToCart = async (product: Product) => {
    const chosenColor = getPreferredColor(product);
    let chosenSize = product.sizes?.[0] || 'One Size';
    if (hasColorVariants(product)) {
      const variants = getColorVariants(product);
      const matched = variants.find(
        (v) => v.name.trim().toLowerCase() === chosenColor.trim().toLowerCase()
      );
      if (matched?.sizeStocks && matched.sizeStocks.length > 0) {
        const availableSize = matched.sizeStocks.find((s) => s.stock > 0) || matched.sizeStocks[0];
        if (availableSize) chosenSize = availableSize.size;
      }
    }
    await addToCart(product, chosenSize, chosenColor, 1);
  };

  const sendMessage = useCallback(
    async (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed || isThinking) return;

      const userMsg: ChatMessage = {
        id: `usr_${Date.now()}`,
        role: 'user',
        text: trimmed,
      };
      const nextHistory = [...messages, userMsg];
      setMessages(nextHistory);
      setInput('');
      setIsThinking(true);

      try {
        const compactCatalog = visibleProducts.slice(0, 80).map((p) => ({
          id: p.id,
          name: p.name,
          category: p.category,
          price: p.price,
          oldPrice: p.oldPrice,
          stock: getProductTotalStock(p),
          colors: hasColorVariants(p)
            ? getColorVariants(p).map((v) => v.name)
            : p.colors || [],
          description: p.description?.slice(0, 140) || '',
        }));

        const cartSummary = {
          itemCount: cartCount,
          subtotal: cartSubtotal,
          items: cart.slice(0, 20).map((c) => ({
            name: c.name,
            color: c.color,
            size: c.size,
            quantity: c.quantity,
            price: c.price,
          })),
        };

        let result: {
          reply: string;
          productIds: string[];
          showCartSummary: boolean;
          showCheckoutCta: boolean;
        } | null = null;

        try {
          const response = await fetch('/api/assistant/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              message: trimmed,
              history: nextHistory.slice(-8).map((m) => ({ role: m.role, text: m.text })),
              catalog: compactCatalog,
              cartSummary,
              settings: {
                storeName: settings.storeName,
                pickupAddress: settings.pickupAddress,
                lagosDeliveryFee: settings.lagosDeliveryFee,
                interstateDeliveryFee: settings.interstateDeliveryFee,
                freeDeliveryThreshold: settings.freeDeliveryThreshold,
                bankName: settings.bankName,
                bankAccountName: settings.bankAccountName,
                bankAccountNumber: settings.bankAccountNumber,
                whatsappNumber: settings.whatsappNumber,
                contactEmail: settings.contactEmail,
              },
            }),
          });
          if (response.ok) {
            const data = (await response.json()) as {
              reply?: string;
              productIds?: string[];
              showCartSummary?: boolean;
              showCheckoutCta?: boolean;
            };
            if (data?.reply) {
              result = {
                reply: data.reply,
                productIds: Array.isArray(data.productIds) ? data.productIds : [],
                showCartSummary: Boolean(data.showCartSummary),
                showCheckoutCta: Boolean(data.showCheckoutCta),
              };
            }
          }
        } catch {
          // Network or static hosting fallback handled cleanly below
        }

        if (!result) {
          result = buildFallbackAssistantReply({
            message: trimmed,
            products: visibleProducts,
            cart,
            cartSubtotal,
            settings,
          });
        }

        const assistantMsg: ChatMessage = {
          id: `ast_${Date.now() + 1}`,
          role: 'assistant',
          text: result.reply,
          productIds: result.productIds,
          showCartSummary: result.showCartSummary,
          showCheckoutCta: result.showCheckoutCta,
        };
        setMessages((prev) => [...prev, assistantMsg]);

        if (speakerOn) {
          speakWithFriendlyVoice(result.reply);
        }
      } finally {
        setIsThinking(false);
      }
    },
    [
      isThinking,
      messages,
      visibleProducts,
      cartCount,
      cartSubtotal,
      cart,
      settings,
      speakerOn,
    ]
  );

  const handleToggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    if (typeof window === 'undefined') return;
    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const RecognitionCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      showToast('Voice mic is not supported in this browser. Please type your message.', 'info');
      return;
    }

    try {
      const recognition = new RecognitionCtor();
      recognition.lang = 'en-NG';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      recognition.continuous = false;

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim() || '';
        setIsListening(false);
        if (transcript) {
          setInput(transcript);
          void sendMessage(transcript);
        }
      };

      recognition.onerror = () => {
        setIsListening(false);
        showToast('Could not hear clearly. Please try again or type your request.', 'info');
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      showToast('Unable to start microphone right now.', 'info');
    }
  };

  return (
    <div className="fixed bottom-20 md:bottom-6 right-3 sm:right-6 z-[60] flex flex-col items-end">
      {/* Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="Houseofomotuns Shopping Assistance"
          className="mb-3 w-[calc(100vw-1.5rem)] sm:w-[390px] max-h-[75dvh] sm:max-h-[580px] rounded-3xl bg-white border-2 border-[#EC4899]/30 shadow-2xl flex flex-col overflow-hidden"
        >
          {/* Pink Header */}
          <div className="shrink-0 bg-[#EC4899] text-white px-4 py-3.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-full bg-white/20 border border-white/40 flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4 text-white" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold leading-tight truncate">
                  Houseofomotuns Shopping Assistance
                </h2>
                <p className="text-[11px] text-pink-100 truncate">
                  Online · Friendly Shopping Help
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleToggleSpeaker}
                aria-label={speakerOn ? 'Mute Omotuns voice' : 'Turn on Omotuns voice'}
                title={speakerOn ? 'Voice On (click to mute)' : 'Listen to Omotuns'}
                className={`w-9 h-9 rounded-full flex items-center justify-center transition-colors cursor-pointer ${
                  speakerOn
                    ? 'bg-white text-[#EC4899]'
                    : 'bg-white/20 text-white hover:bg-white/30'
                }`}
              >
                {speakerOn ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={handleCloseChat}
                aria-label="Close Houseofomotuns Shopping Assistance"
                className="w-9 h-9 rounded-full bg-white/20 text-white hover:bg-white/30 flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Messages Feed */}
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 bg-[#FFF1F2]/60">
            {messages.map((msg) => {
              const isUser = msg.role === 'user';
              const matchedProducts = (msg.productIds || [])
                .map((id) => productMap.get(id))
                .filter((p): p is Product => Boolean(p));

              return (
                <div key={msg.id} className="space-y-2">
                  <div className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs sm:text-[13px] leading-relaxed shadow-sm ${
                        isUser
                          ? 'bg-[#EC4899] text-white rounded-br-sm'
                          : 'bg-white text-zinc-800 border border-pink-100 rounded-bl-sm'
                      }`}
                    >
                      {msg.text}
                    </div>
                  </div>

                  {/* Product Suggestion Cards */}
                  {matchedProducts.length > 0 && (
                    <div className="space-y-2 pl-1">
                      {matchedProducts.map((product) => {
                        const totalStock = getProductTotalStock(product);
                        const variants = hasColorVariants(product) ? getColorVariants(product) : [];
                        const activeColor = getPreferredColor(product);
                        const displayPrice = getVariantEffectivePrice(product, activeColor);
                        const displayImg = getVariantDisplayImage(product, activeColor);
                        const activeStock = hasColorVariants(product)
                          ? getVariantAvailableStock(product, activeColor)
                          : totalStock;

                        return (
                          <div
                            key={product.id}
                            className="rounded-2xl bg-white border border-pink-200 p-2.5 shadow-sm flex flex-col gap-2"
                          >
                            <div className="flex items-center gap-2.5">
                              <button
                                type="button"
                                onClick={() => {
                                  navigate('product', { productId: product.id });
                                }}
                                className="w-14 h-14 rounded-xl overflow-hidden bg-pink-50 border border-pink-100 shrink-0 cursor-pointer"
                              >
                                <img
                                  src={displayImg || BRAND_LOGO_URL}
                                  alt={product.name}
                                  referrerPolicy="no-referrer"
                                  onError={(e) => {
                                    e.currentTarget.src = BRAND_LOGO_URL;
                                  }}
                                  className="w-full h-full object-cover"
                                />
                              </button>

                              <div className="flex-1 min-w-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigate('product', { productId: product.id });
                                  }}
                                  className="text-left text-xs font-bold text-zinc-900 hover:text-[#EC4899] line-clamp-1 cursor-pointer"
                                >
                                  {product.name}
                                </button>
                                <p className="text-[11px] text-zinc-500 truncate">
                                  {product.category}
                                </p>
                                <div className="flex items-center gap-2 mt-0.5">
                                  <span className="text-xs font-extrabold text-[#DB2777] tabular-nums">
                                    {formatNaira(displayPrice)}
                                  </span>
                                  {activeStock <= 0 ? (
                                    <span className="text-[10px] font-semibold text-rose-600">
                                      Sold Out
                                    </span>
                                  ) : (
                                    <span className="text-[10px] font-medium text-pink-600">
                                      {activeStock} left
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            {variants.length > 0 && (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {variants.slice(0, 6).map((v) => {
                                  const vStock = getVariantAvailableStock(product, v.name);
                                  const selected =
                                    v.name.trim().toLowerCase() === activeColor.trim().toLowerCase();
                                  return (
                                    <button
                                      key={v.id || v.name}
                                      type="button"
                                      disabled={vStock <= 0}
                                      onClick={() =>
                                        setSelectedColorsByProduct((prev) => ({
                                          ...prev,
                                          [product.id]: v.name,
                                        }))
                                      }
                                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border transition-colors cursor-pointer ${
                                        vStock <= 0
                                          ? 'bg-zinc-100 text-zinc-400 border-zinc-200 line-through cursor-not-allowed'
                                          : selected
                                          ? 'bg-[#EC4899] text-white border-[#EC4899]'
                                          : 'bg-pink-50 text-pink-800 border-pink-200 hover:bg-pink-100'
                                      }`}
                                    >
                                      {v.name}
                                    </button>
                                  );
                                })}
                              </div>
                            )}

                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                disabled={activeStock <= 0}
                                onClick={() => void handleQuickAddToCart(product)}
                                className="flex-1 min-h-[34px] px-3 rounded-xl bg-[#EC4899] hover:bg-[#DB2777] disabled:bg-zinc-200 disabled:text-zinc-500 text-white text-[11px] font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                              >
                                <ShoppingBag className="w-3.5 h-3.5" />
                                <span>{activeStock <= 0 ? 'Sold Out' : 'Add to Cart'}</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => navigate('product', { productId: product.id })}
                                className="min-h-[34px] px-3 rounded-xl bg-pink-50 hover:bg-pink-100 text-[#DB2777] border border-pink-200 text-[11px] font-semibold cursor-pointer"
                              >
                                View
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {/* Cart Summary & Checkout Card */}
                  {(msg.showCartSummary || msg.showCheckoutCta) && (
                    <div className="rounded-2xl bg-white border border-pink-200 p-3 shadow-sm space-y-2.5 ml-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-zinc-700 inline-flex items-center gap-1.5">
                          <ShoppingBag className="w-3.5 h-3.5 text-[#EC4899]" />
                          Your Bag ({cartCount} item{cartCount === 1 ? '' : 's'})
                        </span>
                        <span className="font-extrabold text-[#DB2777] tabular-nums">
                          {formatNaira(cartSubtotal)}
                        </span>
                      </div>

                      {cartCount > 0 && (
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => navigate('cart')}
                            className="flex-1 min-h-[36px] px-3 rounded-xl bg-pink-50 hover:bg-pink-100 text-[#DB2777] border border-pink-200 text-xs font-bold cursor-pointer"
                          >
                            View Bag
                          </button>
                          <button
                            type="button"
                            onClick={() => navigate('checkout')}
                            className="flex-1 min-h-[36px] px-3 rounded-xl bg-[#EC4899] hover:bg-[#DB2777] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <span>Go to Checkout</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}

            {isThinking && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm bg-white border border-pink-100 px-3.5 py-2.5 text-xs text-pink-600 font-medium shadow-sm">
                  Omotuns is checking the store...
                </div>
              </div>
            )}

            {/* Quick Suggestion Chips when conversation is fresh */}
            {messages.length <= 2 && !isThinking && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {QUICK_PROMPTS.map((promptText) => (
                  <button
                    key={promptText}
                    type="button"
                    onClick={() => void sendMessage(promptText)}
                    className="px-2.5 py-1.5 rounded-xl bg-white hover:bg-pink-50 border border-pink-200 text-[11px] font-semibold text-[#DB2777] transition-colors cursor-pointer"
                  >
                    {promptText}
                  </button>
                ))}
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          {/* Input Bar with Pink Mic Button, Input, and Pink Send Button */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(input);
            }}
            className="shrink-0 bg-white border-t border-pink-100 p-2.5 flex items-center gap-2"
          >
            <button
              type="button"
              onClick={handleToggleMic}
              aria-label={isListening ? 'Stop voice input' : 'Speak product request'}
              title={isListening ? 'Listening... tap to stop' : 'Speak with microphone'}
              className={`w-10 h-10 rounded-full text-white flex items-center justify-center shrink-0 transition-all cursor-pointer ${
                isListening
                  ? 'bg-[#BE185D] ring-4 ring-pink-200 animate-pulse'
                  : 'bg-[#EC4899] hover:bg-[#DB2777]'
              }`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask for a product..."
              aria-label="Ask for a product"
              className="flex-1 min-w-0 h-10 px-3.5 rounded-full bg-pink-50/70 border border-pink-200 text-base sm:text-sm text-zinc-900 placeholder:text-zinc-400 focus:outline-none focus:border-[#EC4899] focus:bg-white"
            />

            <button
              type="submit"
              disabled={!input.trim() || isThinking}
              aria-label="Send message to Omotuns"
              className="w-10 h-10 rounded-full bg-[#EC4899] hover:bg-[#DB2777] disabled:bg-pink-200 text-white flex items-center justify-center shrink-0 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Floating Open Button (Website Pink Only) */}
      {!isOpen && (
        <button
          type="button"
          onClick={handleOpenChat}
          aria-label="Open Houseofomotuns Shopping Assistance"
          className="h-12 sm:h-13 px-4 sm:px-5 rounded-full bg-[#EC4899] hover:bg-[#DB2777] text-white shadow-xl shadow-pink-500/30 border-2 border-white flex items-center gap-2 font-bold text-xs sm:text-sm transition-transform active:scale-95 cursor-pointer"
        >
          <MessageCircleHeart className="w-5 h-5 shrink-0" />
          <span>Omotuns</span>
        </button>
      )}
    </div>
  );
};
