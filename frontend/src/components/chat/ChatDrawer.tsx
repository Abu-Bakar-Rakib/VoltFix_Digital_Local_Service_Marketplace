import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';
import { useSocket } from '../../contexts/SocketContext';
import { useChat } from '../../contexts/ChatContext';
import { chatService } from '../../services/chat.service';
import { Message } from '../../types';
import { UserAvatar } from '../common/UserAvatar';
import { formatBdTime } from '../../utils/dateTime';
import {
  Send,
  Image,
  Check,
  CheckCheck,
  X,
  Clock,
  Phone,
  Lock,
} from 'lucide-react';

interface ChatDrawerProps {
  bookingId: string;
  counterpartName: string;
  counterpartAvatar?: string;
  isOpen: boolean;
  onClose: () => void;
  readOnly?: boolean;
}

export const ChatDrawer: React.FC<ChatDrawerProps> = ({
  bookingId,
  counterpartName,
  counterpartAvatar,
  isOpen,
  onClose,
  readOnly = false,
}) => {
  const { user } = useAuth();
  const { language } = useLanguage();
  const isBn = language === 'bn';
  const { socket, joinBooking, leaveBooking } = useSocket();
  const { markBookingAsRead, refreshUnread } = useChat();
  const [messages, setMessages] = useState<Message[]>([]);
  const [inputText, setInputText] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [isTyping, setIsTyping] = useState(false);
  const [activeTooltipMessageId, setActiveTooltipMessageId] = useState<string | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const typingTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Load message history & join room with auto-polling
  useEffect(() => {
    if (!isOpen || !bookingId) return;

    let isMounted = true;
    const fetchHistory = () => {
      chatService
        .getMessages(bookingId)
        .then((data) => {
          if (!isMounted) return;
          setMessages(data);
          markBookingAsRead(bookingId);
        })
        .catch((err) => {
          console.error('Error loading chat messages:', err);
        });
    };

    fetchHistory();
    joinBooking(bookingId);

    // Poll every 3 seconds for real-time delivery and seen status
    const interval = setInterval(fetchHistory, 3000);

    return () => {
      isMounted = false;
      clearInterval(interval);
      leaveBooking(bookingId);
    };
  }, [isOpen, bookingId, joinBooking, leaveBooking, markBookingAsRead]);

  // Listen for live socket events
  useEffect(() => {
    if (!socket || !isOpen) return;

    const handleNewMessage = (msg: Message) => {
      if (msg.bookingId === bookingId) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) {
            return prev;
          }
          return [...prev, msg];
        });
        if (msg.senderId !== user?.id) {
          markBookingAsRead(bookingId);
        }
      }
    };

    const handleMessagesRead = (data: { bookingId: string; userId: string }) => {
      if (data.bookingId === bookingId) {
        setMessages((prev) =>
          prev.map((m) => (m.senderId === user?.id ? { ...m, isRead: true } : m))
        );
      }
    };

    const handleUserTyping = (data: { bookingId: string }) => {
      if (data.bookingId === bookingId) {
        setIsTyping(true);
      }
    };

    const handleUserStoppedTyping = (data: { bookingId: string }) => {
      if (data.bookingId === bookingId) {
        setIsTyping(false);
      }
    };

    socket.on('new_message', handleNewMessage);
    socket.on('messages_read', handleMessagesRead);
    socket.on('user_typing', handleUserTyping);
    socket.on('user_stopped_typing', handleUserStoppedTyping);

    return () => {
      socket.off('new_message', handleNewMessage);
      socket.off('messages_read', handleMessagesRead);
      socket.off('user_typing', handleUserTyping);
      socket.off('user_stopped_typing', handleUserStoppedTyping);
    };
  }, [socket, bookingId, user, isOpen, markBookingAsRead]);

  // Scroll to bottom on new message
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  if (!isOpen) return null;

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (readOnly) return;
    setInputText(e.target.value);
    if (socket) {
      socket.emit('typing', { bookingId });
      if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
      typingTimeoutRef.current = setTimeout(() => {
        socket.emit('stopped_typing', { bookingId });
      }, 1500);
    }
  };

  const sendMessageContent = async (textToSend: string) => {
    if (readOnly || (!textToSend.trim() && !selectedFile) || isSending) return;

    setIsSending(true);
    const formData = new FormData();
    formData.append('content', textToSend.trim());
    if (selectedFile) {
      formData.append('attachment', selectedFile);
    }

    try {
      const msg = await chatService.sendMessage(bookingId, formData);
      setMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) {
          return prev;
        }
        return [...prev, msg];
      });
      socket?.emit('send_message', { bookingId, message: msg });
      setInputText('');
      setSelectedFile(null);
      refreshUnread();
    } catch (err: any) {
      console.error('Failed to send message:', err);
      alert(err.response?.data?.message || 'Failed to send message. Please try again.');
    } finally {
      setIsSending(false);
    }
  };

  const handleSendMessage = (e: React.FormEvent) => {
    e.preventDefault();
    sendMessageContent(inputText);
  };

  const handleSendQuickLike = () => {
    sendMessageContent('👍');
  };

  // Find the last outgoing message index to show Messenger seen avatar receipt
  const lastOutgoingMessageIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (!msg) continue;
      const isMe = msg.senderId === user?.id || (msg.sender && msg.sender.id === user?.id);
      if (isMe) return i;
    }
    return -1;
  })();

  const lastSeenOutgoingMessageIndex = (() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      const msg = messages[i];
      if (!msg) continue;
      const isMe = msg.senderId === user?.id || (msg.sender && msg.sender.id === user?.id);
      if (isMe && msg.isRead) return i;
    }
    return -1;
  })();

  return (
    <div className="fixed inset-y-0 right-0 z-50 w-full h-[100dvh] sm:max-w-md bg-white dark:bg-[#0D1322] border-l border-slate-200/90 dark:border-white/[0.08] shadow-2xl flex flex-col animate-in slide-in-from-right duration-200 text-slate-900 dark:text-slate-100">
      
      {/* Messenger Header */}
      <div className="px-4 py-3 border-b border-slate-100 dark:border-white/[0.06] flex items-center justify-between bg-white/95 dark:bg-[#0D1322]/95 backdrop-blur-md">
        <div className="flex items-center gap-3">
          <div className="relative">
            <UserAvatar
              name={counterpartName}
              avatarUrl={counterpartAvatar}
              className="w-10 h-10 rounded-full text-xs font-bold ring-2 ring-blue-500/20"
            />
            {!readOnly && (
              <span className="absolute bottom-0 right-0 w-3 h-3 rounded-full bg-emerald-500 border-2 border-white dark:border-[#0D1322]" />
            )}
          </div>

          <div>
            <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-tight line-clamp-1">
              {counterpartName}
            </h3>
            {readOnly ? (
              <div className="flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                <Lock className="w-3 h-3" />
                <span>{isBn ? 'শুধুমাত্র দেখার জন্য' : 'Read-only history'}</span>
              </div>
            ) : (
              <div className="flex items-center gap-1.5 text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{isBn ? 'এখন সক্রিয়' : 'Active now'}</span>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button
            onClick={onClose}
            className="p-2 rounded-full text-slate-400 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.08] transition-colors"
            title="Close Chat"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Messenger Message Feed */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2.5 bg-[#F0F2F5] dark:bg-[#080C14]">
        {messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-6 text-slate-400">
            <div className="w-16 h-16 rounded-full bg-blue-500/10 text-blue-500 flex items-center justify-center mb-3 shadow-inner">
              <UserAvatar
                name={counterpartName}
                avatarUrl={counterpartAvatar}
                className="w-14 h-14 rounded-full text-base font-bold"
              />
            </div>
            <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200">
              Chat with {counterpartName}
            </h4>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs leading-relaxed">
              Send a message, ask questions, or share photos regarding your job.
            </p>
            <button
              onClick={handleSendQuickLike}
              className="mt-4 px-4 py-2 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/40 text-xs font-semibold flex items-center gap-1.5 transition-colors"
            >
              <span>Say hello with</span>
              <span className="text-base">👋</span>
            </button>
          </div>
        ) : (
          messages.map((m, idx) => {
            const isMe = m.senderId === user?.id || (m.sender && m.sender.id === user?.id);
            const isLastMessage = idx === messages.length - 1;
            const isLastOutgoing = idx === lastOutgoingMessageIndex;
            const isLastSeenOutgoing = idx === lastSeenOutgoingMessageIndex;
            const showTooltip = activeTooltipMessageId === m.id;

            const timeStr = formatBdTime(m.createdAt);

            // Is quick thumbs-up message
            const isThumbsUpOnly = m.content === '👍' && !m.attachmentUrl;

            return (
              <div
                key={m.id}
                className={`flex flex-col ${isMe ? 'items-end' : 'items-start'} group`}
                onClick={() => setActiveTooltipMessageId(showTooltip ? null : m.id)}
              >
                <div className={`flex items-end gap-1.5 max-w-[82%] ${isMe ? 'flex-row-reverse' : 'flex-row'}`}>
                  {/* Incoming avatar beside bubble */}
                  {!isMe && (
                    <UserAvatar
                      name={counterpartName}
                      avatarUrl={counterpartAvatar}
                      className="w-6 h-6 rounded-full text-[10px] font-bold shrink-0 mb-0.5"
                    />
                  )}

                  {/* Message Bubble */}
                  <div
                    className={`relative cursor-pointer transition-all ${
                      isThumbsUpOnly
                        ? 'text-4xl py-1 select-none animate-in zoom-in-75'
                        : isMe
                        ? 'bg-[#0084FF] text-white rounded-2xl rounded-br-xs px-3.5 py-2 text-xs shadow-xs leading-relaxed'
                        : 'bg-white dark:bg-[#1E293B] text-slate-900 dark:text-slate-100 rounded-2xl rounded-bl-xs px-3.5 py-2 text-xs shadow-xs border border-slate-200/70 dark:border-white/[0.06] leading-relaxed'
                    }`}
                  >
                    {m.attachmentUrl && (
                      <div className="mb-1.5 overflow-hidden rounded-xl">
                        <img
                          src={m.attachmentUrl}
                          alt="Attachment"
                          className="max-h-52 w-full object-cover rounded-xl hover:scale-105 transition-transform cursor-pointer"
                          onClick={(e) => {
                            e.stopPropagation();
                            window.open(m.attachmentUrl, '_blank');
                          }}
                        />
                      </div>
                    )}
                    {!isThumbsUpOnly && <p className="whitespace-pre-wrap break-words">{m.content}</p>}
                    {isThumbsUpOnly && <span>👍</span>}
                  </div>
                </div>

                {/* Sent / Delivered / Seen Receipt (Classic Messenger) */}
                {isMe && (
                  <div className="flex items-center gap-1 mt-1 pr-1 text-[10px] text-slate-400">
                    {/* If this is the last seen outgoing message, render the counterpart's mini avatar */}
                    {isLastSeenOutgoing && m.isRead ? (
                      <div className="flex items-center gap-1 animate-in fade-in" title="Seen">
                        <span className="text-[10px] text-slate-400 font-medium">Seen</span>
                        <UserAvatar
                          name={counterpartName}
                          avatarUrl={counterpartAvatar}
                          className="w-3.5 h-3.5 rounded-full text-[8px] font-bold ring-1 ring-white dark:ring-[#0D1322]"
                        />
                      </div>
                    ) : isLastOutgoing ? (
                      /* Delivered state: double checkmark */
                      <div className="flex items-center gap-1" title="Delivered">
                        <span className="text-[10px] text-slate-400">Delivered</span>
                        <CheckCheck className="w-3.5 h-3.5 text-blue-500" />
                      </div>
                    ) : showTooltip ? (
                      /* Click to show timestamp */
                      <span className="text-[10px] text-slate-400">{timeStr}</span>
                    ) : null}
                  </div>
                )}

                {/* Incoming message timestamp on click */}
                {!isMe && showTooltip && (
                  <span className="text-[10px] text-slate-400 mt-0.5 pl-8">
                    {timeStr}
                  </span>
                )}
              </div>
            );
          })
        )}

        {isTyping && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-1 pl-1">
            <UserAvatar
              name={counterpartName}
              avatarUrl={counterpartAvatar}
              className="w-5 h-5 rounded-full text-[9px] font-bold"
            />
            <div className="flex items-center gap-1 bg-white dark:bg-slate-800 px-3 py-1.5 rounded-full shadow-xs border border-slate-200 dark:border-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce" />
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.2s]" />
              <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-bounce [animation-delay:0.4s]" />
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {readOnly ? (
        <div className="p-3 px-4 bg-slate-50 dark:bg-white/[0.03] border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-slate-400">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            {isBn
              ? 'সম্পন্ন বা বাতিল হওয়া অর্ডারে নতুন মেসেজ পাঠানো যাবে না।'
              : 'Chat is read-only for completed or cancelled bookings.'}
          </span>
        </div>
      ) : (
        <>
          {/* Selected file preview */}
          {selectedFile && (
            <div className="p-2 px-4 bg-slate-100 dark:bg-slate-800/80 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between text-xs text-slate-800 dark:text-slate-300">
              <span className="truncate max-w-[240px] font-medium">{selectedFile.name}</span>
              <button
                onClick={() => setSelectedFile(null)}
                className="text-rose-500 hover:text-rose-600 p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Messenger Input Bar */}
          <form
            onSubmit={handleSendMessage}
            className="p-2.5 px-3 pb-[max(env(safe-area-inset-bottom),0.625rem)] bg-white dark:bg-[#0D1322] border-t border-slate-100 dark:border-white/[0.06] flex items-center gap-2"
          >
            <input
              type="file"
              ref={fileInputRef}
              accept="image/*,application/pdf"
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  setSelectedFile(e.target.files[0]);
                }
              }}
            />

            {/* Attachment Button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="p-2 rounded-full text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/30 transition-colors shrink-0"
              title="Send photo"
            >
              <Image className="w-5 h-5" />
            </button>

            {/* Messenger Rounded Input */}
            <input
              type="text"
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                }
              }}
              placeholder={`Message ${counterpartName}...`}
              className="flex-1 rounded-full bg-slate-100 dark:bg-slate-800/90 border-0 px-4 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/40 transition-all"
            />

            {/* Messenger Thumbs-Up (👍) / Send Button Toggle */}
            {!inputText.trim() && !selectedFile ? (
              <button
                type="button"
                onClick={handleSendQuickLike}
                disabled={isSending}
                className="p-2 rounded-full text-blue-500 hover:bg-blue-50 dark:hover:bg-blue-950/30 text-lg transition-transform active:scale-125 cursor-pointer shrink-0"
                title="Send a thumbs up"
              >
                👍
              </button>
            ) : (
              <button
                type="submit"
                disabled={isSending}
                className="p-2 rounded-full bg-[#0084FF] hover:bg-blue-600 text-white shadow-sm transition-all cursor-pointer shrink-0 disabled:opacity-40"
                title="Send Message"
              >
                <Send className="w-4 h-4" />
              </button>
            )}
          </form>
        </>
      )}
    </div>
  );
};
