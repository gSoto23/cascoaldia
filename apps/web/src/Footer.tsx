import { operator } from '@radarepp/schema';
import { base } from './base.js';
import { Mark } from './Logo.js';
import { Icon } from './signs.js';

const whatsappLink = `https://wa.me/${operator.whatsapp.replace(/\D/g, '')}`;

export const WhatsAppLink = () => (
  <a href={whatsappLink} target="_blank" rel="noreferrer">
    WhatsApp {operator.whatsapp}
  </a>
);

export const EmailLink = () => <a href={`mailto:${operator.email}`}>{operator.email}</a>;

/** The end of every page, except where someone is deciding who enters. */
export function Footer() {
  return (
    <footer className="footer">
      <Mark />
      <p>
        <a href={`${base}/terminos`}>Términos</a>
        <a href={`${base}/privacidad`}>Privacidad</a>
        <a
          className="contact"
          href={whatsappLink}
          target="_blank"
          rel="noreferrer"
          title={`WhatsApp ${operator.whatsapp}`}
          aria-label={`WhatsApp ${operator.whatsapp}`}
        >
          <Icon name="message" size={16} />
        </a>
        <a
          className="contact"
          href={`mailto:${operator.email}`}
          title={operator.email}
          aria-label={`Escribir a ${operator.email}`}
        >
          <Icon name="mail" size={16} />
        </a>
      </p>
    </footer>
  );
}
