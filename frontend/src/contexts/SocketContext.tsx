import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { io, Socket } from 'socket.io-client';
import { useAuth } from './AuthContext';
import { Notification } from '../types';
import { notificationService } from '../services/chat.service';

interface SocketContextType {
  socket: Socket | null;
  isConnected: boolean;
  notifications: Notification[];
  unreadCount: number;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  joinBooking: (bookingId: string) => void;
  leaveBooking: (bookingId: string) => void;
}

const SocketContext = createContext<SocketContextType | undefined>(undefined);

export const SocketProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [socket, setSocket] = useState<Socket | null>(null);
  const [isConnected, setIsConnected] = useState<boolean>(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);

  // Fetch notifications on login and poll periodically for live updates
  useEffect(() => {
    if (!user) {
      setNotifications([]);
      return;
    }

    let cancelled = false;
    const fetchNotifications = () => {
      notificationService.getNotifications()
        .then((items) => {
          if (!cancelled) setNotifications(items);
        })
        .catch(() => { });
    };

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 10000);
    window.addEventListener('focus', fetchNotifications);
    window.addEventListener('voltfix_refresh_notifications', fetchNotifications);

    return () => {
      cancelled = true;
      clearInterval(interval);
      window.removeEventListener('focus', fetchNotifications);
      window.removeEventListener('voltfix_refresh_notifications', fetchNotifications);
    };
  }, [user]);

  // Manage Socket.io connection lifecycle
  useEffect(() => {
    const token = sessionStorage.getItem('voltfix_token') || localStorage.getItem('voltfix_token');
    const socketInstance = io(window.location.origin, {
      path: '/socket.io',
      auth: { token },
      transports: ['polling'],
      autoConnect: false,
      reconnection: false,
    });

    socketInstance.on('connect_error', () => {
      // Gracefully handle offline or HTTP-only backend
      setIsConnected(false);
    });

    socketInstance.on('connect', () => {
      setIsConnected(true);
    });

    socketInstance.on('disconnect', () => {
      setIsConnected(false);
    });

    // Listen for live in-app notifications
    socketInstance.on('notification', (newNotif: Notification) => {
      setNotifications((prev) => [newNotif, ...prev]);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, [user]);

  const joinBooking = (bookingId: string) => {
    socket?.emit('join_booking', bookingId);
  };

  const leaveBooking = (bookingId: string) => {
    socket?.emit('leave_booking', bookingId);
  };

  const markNotificationRead = async (id: string) => {
    await notificationService.markAsRead(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
  };

  const markAllNotificationsRead = async () => {
    await notificationService.markAllAsRead();
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <SocketContext.Provider
      value={{
        socket,
        isConnected,
        notifications,
        unreadCount,
        markNotificationRead,
        markAllNotificationsRead,
        joinBooking,
        leaveBooking,
      }}
    >
      {children}
    </SocketContext.Provider>
  );
};

export const useSocket = (): SocketContextType => {
  const context = useContext(SocketContext);
  if (!context) {
    throw new Error('useSocket must be used within a SocketProvider');
  }
  return context;
};
