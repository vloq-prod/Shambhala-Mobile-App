import type { ImageSource } from 'expo-image';

import { dashboardImages } from '@/constants/dashboard-images';

// SAMPLE DATA for reviewing the Chats UI. One group chat per booking with the
// client, the sales executive and the site supervisor, plus automatic CRM
// updates. Replaced by the real API once the design is approved.

export type ChatRole = 'Sales Executive' | 'Site Supervisor' | 'Architect' | 'Client' | 'Team';

export interface ChatMember {
  id: number;
  name: string;
  role: ChatRole;
  phone: string;
  online?: boolean;
}

/** Sent -> delivered -> read, for the client's own messages. */
export type Delivery = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

export type AutoKind = 'stage' | 'visit' | 'dispatch' | 'payment' | 'complaint';

interface Base {
  id: string;
  at: string; // ISO timestamp
  /** null = the client (you). */
  senderId: number | null;
  delivery?: Delivery;
  replyTo?: string;
  deleted?: boolean;
  /** Signed URL of the photo / document / voice file (live chats). */
  fileUrl?: string;
  /** Couldn't be sent (live chats). */
  failed?: boolean;
  /** Emoji reactions; `mine` marks the client's own. */
  reactions?: { emoji: string; count: number; mine?: boolean }[];
}

export type ChatMessage =
  | (Base & { kind: 'text'; text: string })
  | (Base & { kind: 'photo'; image: ImageSource | number; caption?: string; isVideo?: boolean })
  | (Base & { kind: 'document'; name: string; size: string; pages?: number })
  | (Base & { kind: 'voice'; seconds: number })
  | (Base & { kind: 'auto'; auto: AutoKind; title: string; body: string });

export interface ChatThread {
  projectId: number;
  projectName: string;
  leadCode: string;
  members: ChatMember[];
  /** Shown at the top of the conversation. */
  workingHours: string;
  unread: number;
  /** Member currently typing (shown in the chat list). */
  typingId?: number;
  messages: ChatMessage[];
}

const riya: ChatMember = {
  id: 11,
  name: 'Riya Kulkarni',
  role: 'Sales Executive',
  phone: '+919876543210',
  online: true,
};
const imran: ChatMember = {
  id: 12,
  name: 'Imran Shaikh',
  role: 'Site Supervisor',
  phone: '+919812345678',
};

// Relative times keep the sample looking current ("Today", "Yesterday").
const ago = (days: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

export const chatThreads: ChatThread[] = [
  {
    projectId: 128,
    projectName: 'Mehta Residence',
    leadCode: 'VLOQ-128',
    members: [riya, imran],
    workingHours: 'The team usually replies between 10 AM and 7 PM',
    unread: 2,
    messages: [
      {
        id: 'm1',
        kind: 'auto',
        auto: 'stage',
        title: 'Booking confirmed',
        body: 'Welcome to the Shambhala family! Riya and Imran will look after your project.',
        at: ago(6, 11, 5),
        senderId: 0,
      },
      {
        id: 'm2',
        kind: 'text',
        text: 'Hi Mr. Mehta! I’m Riya, your sales executive. Please share a few photos of the kitchen walls before the final measurement.',
        at: ago(6, 11, 20),
        senderId: 11,
      },
      {
        id: 'm3',
        kind: 'photo',
        image: dashboardImages.kitchen,
        caption: 'Kitchen as of today',
        at: ago(6, 13, 2),
        senderId: null,
        delivery: 'read',
      },
      {
        id: 'm4',
        kind: 'text',
        text: 'Is this enough or do you need the other wall too?',
        at: ago(6, 13, 3),
        senderId: null,
        delivery: 'read',
      },
      {
        id: 'm5',
        kind: 'text',
        text: 'This is perfect, thank you! The other wall can be covered during the visit.',
        at: ago(6, 13, 30),
        senderId: 11,
        replyTo: 'm4',
        reactions: [{ emoji: '👍', count: 1, mine: true }],
      },
      {
        id: 'm6',
        kind: 'auto',
        auto: 'visit',
        title: 'Final measurement scheduled',
        body: 'Fri, 28 Nov · 11:00 AM. Imran Shaikh will visit your site.',
        at: ago(1, 10, 0),
        senderId: 0,
      },
      {
        id: 'm7',
        kind: 'document',
        name: 'Appliance-specs.pdf',
        size: '1.2 MB',
        pages: 4,
        at: ago(1, 18, 12),
        senderId: null,
        delivery: 'read',
      },
      {
        id: 'm8',
        kind: 'voice',
        seconds: 24,
        at: ago(1, 18, 14),
        senderId: null,
        delivery: 'read',
      },
      {
        id: 'm9',
        kind: 'text',
        text: 'Got the appliance list. I’ll bring the hob cut-out size with me.',
        at: ago(1, 19, 5),
        senderId: 12,
        reactions: [{ emoji: '🙏', count: 1, mine: true }],
      },
      {
        id: 'm10',
        kind: 'auto',
        auto: 'payment',
        title: 'Payment received',
        body: 'We’ve received ₹2,00,000 towards your design approval. Thank you!',
        at: ago(0, 10, 15),
        senderId: 0,
      },
      {
        id: 'm11',
        kind: 'text',
        text: 'Good morning! I’ll reach your site at 11 tomorrow as planned.',
        at: ago(0, 10, 40),
        senderId: 12,
      },
      { id: 'm12', kind: 'voice', seconds: 9, at: ago(0, 10, 42), senderId: 12 },
    ],
  },
  {
    projectId: 131,
    projectName: 'Mehta Farmhouse',
    leadCode: 'VLOQ-131',
    members: [
      riya,
      {
        id: 13,
        name: 'Sanjay Patil',
        role: 'Site Supervisor',
        phone: '+919800011122',
        online: true,
      },
    ],
    workingHours: 'The team usually replies between 10 AM and 7 PM',
    unread: 0,
    typingId: 13,
    messages: [
      {
        id: 'f1',
        kind: 'auto',
        auto: 'dispatch',
        title: 'Dispatch scheduled',
        body: 'Mon, 1 Dec · Driver: Ramesh (+91 98765 11111). Please keep space for unloading.',
        at: ago(3, 9, 30),
        senderId: 0,
      },
      {
        id: 'f2',
        kind: 'text',
        text: 'Noted, thanks. The gate will be open from 9 AM.',
        at: ago(3, 12, 10),
        senderId: null,
        delivery: 'read',
      },
    ],
  },
];

export const chatUnreadTotal = () => chatThreads.reduce((n, t) => n + t.unread, 0);

export const memberById = (thread: ChatThread, id: number | null) =>
  id === null ? null : (thread.members.find((m) => m.id === id) ?? null);

/** Replies the demo "team" sends after the client writes. */
export const demoReplies = [
  'Thanks! I’ll check and get back to you shortly.',
  'Noted. I’ll update you once it’s done.',
  'Sure, happy to help!',
];
