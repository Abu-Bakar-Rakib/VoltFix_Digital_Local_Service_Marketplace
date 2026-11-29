import React, { createContext, useContext, useEffect, useState, useCallback, ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { useSocket } from './SocketContext';
import { chatService } from '../services/chat.service';

interface ChatContextType {
  totalUnread: number;
  unreadByBooking: Record<string, number>;
  refreshUnread: () => Promise<void>;
  markBookingAsRead: (bookingId: string) => void;
  activeChatBookingId: string | null;
  activeCounterpartName: string;
  activeCounterpartAvatar?: string;
  isChatOpen: boolean;
  openChat: (bookingId: string, counterpartName?: string, counterpartAvatar?: string) => void;
  closeChat: () => void;
}

const ChatContext = createContext<ChatContextType | undefined>(undefined);

export const ChatProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const { socket } = useSocket();
  const [totalUnread, setTotalUnread] = useState<number>(0);
  const [unreadByBooking, setUnreadByBooking] = useState<Record<string, number>>({});
  const [activeChatBookingId, setActiveChatBookingId] = useState<string | null>(null);
  const [activeCounterpartName, setActiveCounterpartName] = useState<string>('Specialist');
  const [activeCounterpartAvatar, setActiveCounterpartAvatar] = useState<string | undefined>(undefined);
  const [isChatOpen, setIsChatOpen] = useState<boolean>(false);

  const refreshUnread = useCallback(async () => {
    if (!user) {
      setTotalUnread(0);
      setUnreadByBooking({});
      return;
    }
    try {
      const data = await chatService.getUnreadCounts();
      setTotalUnread(data.totalUnread || 0);
      setUnreadByBooking(data.byBooking || {});
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    refreshUnread();
    if (!user) return;

    // Poll every 4s so unread notification updates in real time when message passes
    const interval = setInterval(refreshUnread, 4000);
    return () => clearInterval(interval);
  }, [user, refreshUnread]);

  // Listen to socket events for real-time updates
  useEffect(() => {
    if (!socket) return;

    const handleNewMessage = (msg: any) => {
      if (msg.senderId !== user?.id) {
        if (isChatOpen && msg.bookingId === activeChatBookingId) {
          // Chat is currently open, mark as read
          chatService.markAsRead(msg.bookingId).catch(() => {});
        } else {
          // Increment unread count in real time
          refreshUnread();
        }
      }
    };

    const handleMessagesRead = () => {
      refreshUnread();
    };

    socket.on('new_message', handleNewMessage);
    socket.on('messages_read', handleMessagesRead);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('messages_read', handleMessagesRead);
    };
  }, [socket, user, isChatOpen, activeChatBookingId, refreshUnread]);

  const markBookingAsRead = useCallback((bookingId: string) => {
    setUnreadByBooking((prev) => {
      const current = prev[bookingId] || 0;
      if (current === 0) return prev;
      const copy = { ...prev };
      delete copy[bookingId];
      setTotalUnread((t) => Math.max(0, t - current));
      return copy;
    });
    chatService.markAsRead(bookingId).catch(() => {});
  }, []);

  const openChat = useCallback((bookingId: string, counterpartName?: string, counterpartAvatar?: string) => {
    setActiveChatBookingId(bookingId);
    if (counterpartName) setActiveCounterpartName(counterpartName);
    if (counterpartAvatar) setActiveCounterpartAvatar(counterpartAvatar);
    setIsChatOpen(true);
    markBookingAsRead(bookingId);
  }, [markBookingAsRead]);

  const closeChat = useCallback(() => {
    setIsChatOpen(false);
    setActiveChatBookingId(null);
  }, []);

  return (
    <ChatContext.Provider
      value={{
        totalUnread,
        unreadByBooking,
        refreshUnread,
        markBookingAsRead,
        activeChatBookingId,
        activeCounterpartName,
        activeCounterpartAvatar,
        isChatOpen,
        openChat,
        closeChat,
      }}
    >
      {children}
    </ChatContext.Provider>
  );
};

export const useChat = (): ChatContextType => {
  const context = useContext(ChatContext);
  if (!context) {
    throw new Error('useChat must be used within a ChatProvider');
  }
  return context;
};
