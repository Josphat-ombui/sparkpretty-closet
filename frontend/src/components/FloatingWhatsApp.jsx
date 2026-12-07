import { useState, useEffect } from 'react';
import { MessageCircle, Phone } from 'lucide-react';
import { useContent } from '../context/ContentContext';
import { useTheme } from '../context/ThemeContext';

export default function FloatingWhatsApp() {
  const [expanded, setExpanded] = useState(false);
  const { get } = useContent();
  const { theme } = useTheme();

  const phoneIntl = get('contact_whatsapp', '254729366991');
  const phone = get('contact_phone', '0729366991');
  const ctaText = get('whatsapp_cta', 'Chat on WhatsApp');
  const ctaSubtext = get('whatsapp_subtext', 'Questions about sizing, delivery, or an order?');

  // Auto-open once on first visit (after short delay)
  useEffect(() => {
    const hasSeen = localStorage.getItem('sparkpretty_wa_seen');
    if (!hasSeen) {
      const timer = setTimeout(() => setExpanded(true), 2500);
      return () => clearTimeout(timer);
    }
  }, []);

  const dismiss = () => {
    localStorage.setItem('sparkpretty_wa_seen', '1');
    setExpanded(false);
  };

  const waUrl = `https://wa.me/${phoneIntl}?text=Hi Sparkpretty, I have a question about your products.`;

  return (
    <>
      {/* Floating button */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="fixed bottom-6 right-6 z-[60] flex items-center gap-2 px-4 py-3 rounded-full bg-white text-black shadow-[0_20px_60px_rgba(0,0,0,0.15)] hover:scale-105 transition-transform duration-200 border border-white"
        aria-label={expanded ? 'Close WhatsApp chat' : 'Open WhatsApp chat'}
        title={expanded ? 'Close WhatsApp chat' : 'Chat with us on WhatsApp'}
      >
        <div className="w-10 h-10 rounded-full bg-[#25D366] flex items-center justify-center text-white flex-shrink-0 shadow-md">
          <MessageCircle size={20} />
        </div>
        <span className="text-sm font-semibold hidden md:block">WhatsApp</span>
        <Phone size={16} className="hidden md:block" />
      </button>

      {/* Expanded tooltip / bubble */}
      {expanded && (
        <div
          className="fixed bottom-20 right-6 z-[60] animate-[fadeIn_0.3s_ease-out]"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="bg-white text-black rounded-lg shadow-[0_20px_60px_rgba(0,0,0,0.15)] p-4 w-64 border border-black/5 flex flex-col gap-2">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-full bg-[#25D366] flex items-center justify-center text-white mt-0.5 flex-shrink-0">
                <MessageCircle size={16} />
              </div>
              <div>
                <p className="font-semibold text-sm">{ctaText}</p>
                <p className="text-xs text-black/60 leading-tight">{ctaSubtext}</p>
              </div>
            </div>
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#25D366] text-white text-sm font-semibold hover:bg-[#1eb758] transition-colors"
            >
              <Phone size={16} /> {phone}
            </a>
            <button
              onClick={dismiss}
              className="mt-1 text-xs text-black/40 hover:text-black transition-colors"
              aria-label="Dismiss"
            >
              Not now
            </button>
          </div>
          <div className="absolute bottom-[-6px] right-3 w-0 h-0 border-6 border-transparent border-t-white" aria-hidden="true" />
        </div>
      )}
    </>
  );
}
