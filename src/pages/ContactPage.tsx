import React, { useState } from 'react';
import {
  CheckCircle2,
  Clock,
  ExternalLink,
  Facebook,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Send,
} from 'lucide-react';
import { useSiteData } from '../context/SiteDataContext';
import { submitContactMessage } from '../lib/repository';

const LOCALITIES = ['Carlos Tejedor', 'Tres Algarrobos', 'Colonia Seré', 'Timote', 'Curarú', 'Otra'];

function buildEmailLinks(
  toEmail: string,
  payload: { name: string; email: string; phone?: string; locality: string; message: string },
) {
  const subject = `Consulta web UCR Carlos Tejedor — ${payload.name} (${payload.locality})`;
  const body = [
    `Nombre: ${payload.name}`,
    `Email: ${payload.email}`,
    `Teléfono: ${payload.phone || 'No informado'}`,
    `Localidad: ${payload.locality}`,
    '',
    'Mensaje:',
    payload.message,
  ].join('\n');

  const mailtoUrl = `mailto:${encodeURIComponent(toEmail)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  const gmailWebUrl = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(toEmail)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return { mailtoUrl, gmailWebUrl, toEmail };
}

function buildWhatsAppUrl(phoneRaw: string): string | null {
  const digits = phoneRaw.replace(/\D/g, '');
  if (digits.length < 8) return null;
  const normalized = digits.startsWith('54') ? digits : `549${digits}`;
  return `https://wa.me/${normalized}`;
}

export function ContactPage() {
  const { snapshot } = useSiteData();
  const { siteContent } = snapshot;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [locality, setLocality] = useState('Carlos Tejedor');
  const [message, setMessage] = useState('');
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState(''); // simple antispam
  const [submitting, setSubmitting] = useState(false);
  const [sentLinks, setSentLinks] = useState<{
    mailtoUrl: string;
    gmailWebUrl: string;
    toEmail: string;
  } | null>(null);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    if (honeypot.trim().length > 0) {
      setSent(true);
      return;
    }
    if (!consent) {
      setError('Debés aceptar el aviso de privacidad para enviar tu mensaje.');
      return;
    }
    setSubmitting(true);
    try {
      const payload = {
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        locality,
        message: message.trim(),
        consentPrivacy: consent,
      };
      // 1. Save message directly to Supabase (always preserved in /admin -> Mensajes)
      await submitContactMessage(payload);

      // 2. Prepare zero-cost mailto + Gmail Web links prefilled with the message
      const targetEmail = siteContent.contactEmail?.trim();
      if (targetEmail) {
        const links = buildEmailLinks(targetEmail, payload);
        setSentLinks(links);
        // Trigger native mailto (opens Gmail/Mail app cleanly on mobile & configured desktops)
        window.location.href = links.mailtoUrl;
      } else {
        setSentLinks(null);
      }

      setSent(true);
      setName('');
      setEmail('');
      setPhone('');
      setMessage('');
      setConsent(false);
    } catch (err) {
      setError(`No se pudo enviar el mensaje: ${(err as Error).message}`);
    } finally {
      setSubmitting(false);
    }
  }

  const whatsappUrl = siteContent.contactPhone ? buildWhatsAppUrl(siteContent.contactPhone) : null;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="space-y-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-[#C8102E]">
          Comité de Distrito
        </span>
        <h1 className="text-3xl sm:text-4xl font-bold text-slate-950">Contacto</h1>
        <p className="text-slate-600 max-w-2xl">
          Acercanos tus consultas, inquietudes o propuestas para tu barrio o localidad.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-xs">
          {sent ? (
            <div className="py-8 text-center space-y-4">
              <CheckCircle2 className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-xl font-bold text-slate-900">¡Mensaje registrado!</h2>
              <p className="text-sm text-slate-600 max-w-md mx-auto">
                Tu consulta ya quedó guardada para el equipo del Comité. Si además querés enviarla
                desde tu correo electrónico, usá cualquiera de estos accesos con el texto ya
                escrito:
              </p>

              {sentLinks && (
                <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                  <a
                    href={sentLinks.gmailWebUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C8102E] text-white text-xs font-semibold hover:bg-[#A60D26] transition-colors"
                  >
                    <Mail className="w-4 h-4" />
                    Abrir en Gmail web
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                  <a
                    href={sentLinks.mailtoUrl}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 transition-colors"
                  >
                    <Mail className="w-4 h-4 text-[#C8102E]" />
                    Abrir app de correo
                  </a>
                </div>
              )}

              <div className="pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSent(false);
                    setSentLinks(null);
                  }}
                  className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
                >
                  Enviar otro mensaje
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              <h2 className="text-xl font-bold text-slate-900">Escribinos un mensaje</h2>

              {/* Honeypot antispam hidden field */}
              <input
                type="text"
                tabIndex={-1}
                autoComplete="off"
                value={honeypot}
                onChange={(e) => setHoneypot(e.target.value)}
                className="hidden"
                aria-hidden="true"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nombre y apellido *
                  </label>
                  <input
                    required
                    minLength={2}
                    maxLength={120}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Correo electrónico *
                  </label>
                  <input
                    type="email"
                    required
                    maxLength={160}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Teléfono / WhatsApp (opcional)
                  </label>
                  <input
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Localidad
                  </label>
                  <select
                    value={locality}
                    onChange={(e) => setLocality(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
                  >
                    {LOCALITIES.map((loc) => (
                      <option key={loc} value={loc}>
                        {loc}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mensaje o propuesta *
                </label>
                <textarea
                  required
                  minLength={5}
                  maxLength={3000}
                  rows={4}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-200 focus:border-[#C8102E]"
                />
              </div>

              <label className="flex items-start gap-2.5 text-xs text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consent}
                  onChange={(e) => setConsent(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#C8102E] focus:ring-[#C8102E]"
                />
                <span>
                  Acepto que los datos enviados sean utilizados exclusivamente para responder esta
                  consulta, conforme a la Ley Nacional N° 25.326 de Protección de Datos Personales.
                </span>
              </label>

              {error && (
                <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-700">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C8102E] text-white text-sm font-semibold hover:bg-[#A60D26] disabled:opacity-60 transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Enviando...' : 'Enviar mensaje'}
              </button>
            </form>
          )}
        </div>

        {/* Contact info + Map */}
        <div className="lg:col-span-5 space-y-5">
          <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
            <h2 className="text-lg font-bold text-slate-900">Datos del Comité</h2>
            <ul className="space-y-3 text-sm text-slate-700">
              <li className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#C8102E] mt-0.5 shrink-0" />
                <span>{siteContent.contactAddress}</span>
              </li>
              {siteContent.contactHours && (
                <li className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[#C8102E] mt-0.5 shrink-0" />
                  <span>{siteContent.contactHours}</span>
                </li>
              )}
              {siteContent.contactEmail && (
                <li className="flex items-start gap-3">
                  <Mail className="w-4 h-4 text-[#C8102E] mt-0.5 shrink-0" />
                  <a
                    href={`mailto:${siteContent.contactEmail}`}
                    className="hover:text-[#C8102E] underline"
                  >
                    {siteContent.contactEmail}
                  </a>
                </li>
              )}
              {siteContent.contactPhone && (
                <li className="flex items-start gap-3">
                  {whatsappUrl ? (
                    <>
                      <MessageCircle className="w-4 h-4 text-emerald-600 mt-0.5 shrink-0" />
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="hover:text-emerald-700 font-medium underline"
                      >
                        {siteContent.contactPhone} (WhatsApp)
                      </a>
                    </>
                  ) : (
                    <>
                      <Phone className="w-4 h-4 text-[#C8102E] mt-0.5 shrink-0" />
                      <span>{siteContent.contactPhone}</span>
                    </>
                  )}
                </li>
              )}
              <li className="flex items-start gap-3">
                <Instagram className="w-4 h-4 text-[#C8102E] mt-0.5 shrink-0" />
                <a
                  href={siteContent.contactInstagram}
                  target="_blank"
                  rel="noreferrer"
                  className="hover:text-[#C8102E] font-medium underline"
                >
                  @ucrtejedor (Instagram)
                </a>
              </li>
              {siteContent.contactFacebook && (
                <li className="flex items-start gap-3">
                  <Facebook className="w-4 h-4 text-[#C8102E] mt-0.5 shrink-0" />
                  <a
                    href={siteContent.contactFacebook}
                    target="_blank"
                    rel="noreferrer"
                    className="hover:text-[#C8102E] font-medium underline"
                  >
                    UCR Carlos Tejedor (Facebook)
                  </a>
                </li>
              )}
            </ul>
          </div>

          {siteContent.contactMapEmbedUrl && (
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs">
              <iframe
                title="Ubicación Comité UCR Carlos Tejedor"
                src={siteContent.contactMapEmbedUrl}
                className="w-full h-64 border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
