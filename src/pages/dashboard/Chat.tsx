import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { ScrollArea } from "@/components/ui/scroll-area"
import { SendIcon, Bot, User, Loader2, Image as ImageIcon, X, Trash2, Plus, MessageSquare } from "lucide-react"
import { useState, useRef, useEffect } from "react"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { v4 as uuidv4 } from 'uuid'
import ReactMarkdown from 'react-markdown'
import remarkMath from 'remark-math'
import rehypeKatex from 'rehype-katex'
import 'katex/dist/katex.min.css'
import { useAuth } from "@/context/AuthContext"

const OPENROUTER_API_KEY = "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";

type Message = {
    role: 'assistant' | 'user';
    content: string;
    type?: 'text' | 'image';
    imageUrl?: string; 
};

type ChatSession = {
    id: string;
    title: string;
    messages: Message[];
    createdAt: number;
};

export default function ChatPage() {
  const { user, updateUser } = useAuth();

  // Load sessions from localStorage or migrate old history
  const [sessions, setSessions] = useState<ChatSession[]>(() => {
      const savedSessions = localStorage.getItem('chat_sessions');
      if (savedSessions) {
          try {
            return JSON.parse(savedSessions);
          } catch (e) {
            console.error("Failed to parse sessions", e);
          }
      }
      
      // Migration for existing user data (single chat history)
      const oldHistory = localStorage.getItem('chat_history');
      if (oldHistory) {
          try {
            const parsed = JSON.parse(oldHistory);
            if (Array.isArray(parsed)) {
                return [{
                    id: uuidv4(),
                    title: 'Предыдущий чат',
                    messages: parsed,
                    createdAt: Date.now()
                }];
            }
          } catch (e) {
            console.error("Failed to parse old history", e);
          }
      }

      // Default empty state
      return [{
          id: uuidv4(),
          title: 'Новый чат',
          messages: [{ role: 'assistant', content: 'Привет! Я ваш AI-ассистент. Чем могу помочь?', type: 'text' }],
          createdAt: Date.now()
      }];
  });

  const [activeSessionId, setActiveSessionId] = useState<string>(() => {
      const savedId = localStorage.getItem('active_chat_id');
      return savedId || "";
  });

  // Ensure active session exists, fallback to first one or create new
  useEffect(() => {
    if (sessions.length === 0) {
        const newId = uuidv4();
        setSessions([{
            id: newId,
            title: 'Новый чат',
            messages: [{ role: 'assistant', content: 'Привет! Я ваш AI-ассистент. Чем могу помочь?', type: 'text' }],
            createdAt: Date.now()
        }]);
        setActiveSessionId(newId);
    } else if (!sessions.find(s => s.id === activeSessionId)) {
        setActiveSessionId(sessions[0].id);
    }
  }, [sessions, activeSessionId]);

  const activeSession = sessions.find(s => s.id === activeSessionId) || sessions[0];
  const messages = activeSession ? activeSession.messages : [];

  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [mode, setMode] = useState<'chat' | 'image'>('chat');
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();

  // Calculate Quota for UI
  const getQuotaStats = () => {
      if (!user) return { used: 0, limit: 5, plan: 'free' };
      const plan = user.subscription?.plan || 'free';
      let limit = 5;
      if (plan === 'standard') limit = 1000;
      if (plan === 'premium') limit = Infinity;
      return { used: user.quota?.used || 0, limit, plan };
  };
  
  const { used, limit, plan } = getQuotaStats();

  // Persist sessions
  useEffect(() => {
      localStorage.setItem('chat_sessions', JSON.stringify(sessions));
      localStorage.setItem('active_chat_id', activeSessionId);
  }, [sessions, activeSessionId]);

  useEffect(() => {
    if (scrollRef.current) {
        scrollRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (user && user.stats && user.stats.chatsCount !== sessions.length) {
         updateUser({
            stats: {
                ...user.stats,
                chatsCount: sessions.length
            }
         }, true);
    }
  }, [sessions.length, user, updateUser]);

  const createNewChat = () => {
      const newSession: ChatSession = {
          id: uuidv4(),
          title: 'Новый чат',
          messages: [{ role: 'assistant', content: 'Привет! Я ваш AI-ассистент. Чем могу помочь?', type: 'text' }],
          createdAt: Date.now()
      };
      setSessions(prev => [newSession, ...prev]);
      setActiveSessionId(newSession.id);
      setMode('chat');
  };

  const deleteSession = (e: React.MouseEvent, id: string) => {
      e.stopPropagation();
      const newSessions = sessions.filter(s => s.id !== id);
      setSessions(newSessions); // Effect will handle empty state re-creation
  };

  // Helper to update messages for the active session
  const updateActiveSessionMessages = (updateFn: (prevMessages: Message[]) => Message[]) => {
      setSessions(prev => prev.map(session => {
          if (session.id === activeSessionId) {
              const newMessages = updateFn(session.messages);
              // Update title based on first user question if it's the generic title
              let newTitle = session.title;
              if (session.title === 'Новый чат') {
                  const firstUserMsg = newMessages.find(m => m.role === 'user');
                  if (firstUserMsg && firstUserMsg.content) {
                      newTitle = firstUserMsg.content.slice(0, 30) + (firstUserMsg.content.length > 30 ? '...' : '');
                  }
              }
              return { ...session, messages: newMessages, title: newTitle };
          }
          return session;
      }));
  };

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
        const reader = new FileReader();
        reader.onloadend = () => {
            setSelectedImage(reader.result as string);
        };
        reader.readAsDataURL(file);
    }
  };

  const handleSend = async () => {
    // Block interaction in Image mode for now (Development State)
    if (mode === 'image') {
        toast({
            title: "В разработке",
            description: "Генерация изображений временно недоступна.",
            variant: "default"
        });
        return;
    }

    if ((!input.trim() && !selectedImage) || isLoading) return;

    // CHECK QUOTAS BEFORE OPTIMISTIC UI
    if (user) {
        const now = Date.now();
        const lastReset = user.quota?.lastReset || 0;
        const oneDay = 24 * 60 * 60 * 1000;
        
        // Reset check (client side prediction)
        let currentUsed = user.quota?.used || 0;
        if (now - lastReset > oneDay) {
            currentUsed = 0;
            // We'll update the reset time in the actual update call
        }

        const plan = user.subscription?.plan || 'free';
        // Admin override can be here, but let's enforce based on Plan usually.
        // If user is Admin, they should give themselves Premium to bypass.
        
        let planLimit = 5;
        if (plan === 'standard') planLimit = 1000;
        if (plan === 'premium') planLimit = 999999;
        
        if (currentUsed >= planLimit) {
             toast({
                title: "Лимит исчерпан",
                description: `Вы исчерпали лимит запросов (${planLimit}) для тарифа ${plan.toUpperCase()}. Обновите подписку.`,
                variant: "destructive"
            });
            return;
        }

        // Increment usage
        // We await this to ensure state consistency
        await updateUser({ 
            quota: { 
                used: currentUsed + 1, 
                lastReset: (now - lastReset > oneDay) ? now : lastReset 
            } 
        }, true);
    }

    const userContent = input;
    const userImage = selectedImage;
    
    // Optimistic UI update
    const userMessage: Message = { 
        role: 'user', 
        content: userContent, 
        type: 'text',
        imageUrl: userImage || undefined
    };

    updateActiveSessionMessages(prev => [...prev, userMessage]);
    
    setInput('');
    setSelectedImage(null);
    setIsLoading(true);

    try {
        if (mode === 'image') {
           // ... Code hidden/disabled for now ... 
        } else {
            // Chat Mode
            const apiMessages = messages.map(m => ({
                role: m.role,
                content: m.content || "" 
            }));
            
            const newMessage = { 
                role: 'user', 
                content: userContent 
            };
            
            // Handle image input for chat (multimodal) if exists
            if (userImage) {
               (newMessage as any).content = [
                    { type: "text", text: userContent || "Image description request" },
                    { type: "image_url", image_url: { url: userImage } }
                ];
            }

            console.log("Sending chat request...", { apiMessages, newMessage });

            const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
                method: "POST",
                headers: {
                    "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
                    "HTTP-Referer": window.location.origin,
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    "model": "google/gemini-2.5-flash-lite-preview-09-2025", 
                    "messages": [
                        ...apiMessages, 
                        newMessage
                    ]
                })
            });

            if (!response.ok) {
                const err = await response.json().catch(() => ({}));
                console.error("Chat API Error:", err);
                throw new Error(err.error?.message || `Chat API error: ${response.status}`);
            }

            const data = await response.json();
            const assistantMessage = data.choices[0].message;

            updateActiveSessionMessages(prev => [...prev, {
                role: 'assistant',
                content: assistantMessage.content || "...",
                type: 'text'
            }]);

            // Track Token Usage
            if (user && user.stats) {
                const estimatedInput = Math.ceil((userContent?.length || 0) / 4);
                const estimatedOutput = Math.ceil((assistantMessage.content?.length || 0) / 4);
                const totalTokens = estimatedInput + estimatedOutput;
                
                updateUser({
                    stats: {
                        ...user.stats,
                        tokensUsed: (user.stats.tokensUsed || 0) + totalTokens
                    }
                }, true);
            }
        }
    } catch (error: any) {
        console.error("Chat error:", error);
        toast({
            title: "Ошибка",
            description: error.message || "Произошла ошибка при выполнении запроса.",
            variant: "destructive"
        });
        updateActiveSessionMessages(prev => [...prev, { role: 'assistant', content: `Ошибка: ${error.message || 'Не удалось получить ответ.'}`, type: 'text' }]);
    } finally {
        setIsLoading(false);
    }
  };

  return (
    <div className="flex h-[calc(100vh-6rem)] gap-4">
      {/* Sidebar - History */}
      <Card className="w-64 hidden md:flex flex-col border-r shadow-sm h-full rounded-tr-none rounded-br-none border-0 bg-card/50">
         <CardHeader className="p-3 border-b">
             <Button onClick={createNewChat} className="w-full justify-start gap-2" variant="outline">
                 <Plus className="h-4 w-4" />
                 Новый чат
             </Button>
         </CardHeader>
         <CardContent className="flex-1 p-0 overflow-hidden">
             <ScrollArea className="h-full">
                 <div className="flex flex-col gap-1 p-2">
                     <p className="text-xs font-semibold text-muted-foreground px-2 py-1 mb-1">История</p>
                     {sessions.map(session => (
                         <div 
                            key={session.id}
                            onClick={() => setActiveSessionId(session.id)}
                            className={`group flex items-center gap-2 px-3 py-2 text-sm rounded-md cursor-pointer transition-colors ${
                                activeSessionId === session.id 
                                ? 'bg-secondary text-secondary-foreground' 
                                : 'hover:bg-muted text-muted-foreground hover:text-foreground'
                            }`}
                         >
                             <MessageSquare className="h-4 w-4 shrink-0" />
                             <span className="truncate flex-1 text-left">{session.title}</span>
                             <Button
                                variant="ghost" 
                                size="icon" 
                                className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity"
                                onClick={(e) => deleteSession(e, session.id)}
                            >
                                <Trash2 className="h-3 w-3 text-muted-foreground hover:text-destructive" />
                            </Button>
                         </div>
                     ))}
                 </div>
             </ScrollArea>
         </CardContent>
      </Card>

      {/* Main Chat Area */}
      <Card className="flex-1 flex flex-col shadow-sm h-full md:rounded-tl-none md:rounded-bl-none">
        <CardHeader className="border-b px-4 py-3">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Bot className="h-5 w-5 text-primary" />
                    <CardTitle className="text-lg hidden md:block">{activeSession?.title || "AI Chat"}</CardTitle>
                    <CardTitle className="text-lg md:hidden">AI Assistant</CardTitle>
                </div>
                
                {user && (
                    <div className="flex items-center gap-2 px-4 border-r mr-4">
                        <div className="flex flex-col items-end text-xs">
                           <span className="text-muted-foreground whitespace-nowrap font-medium">{used} / {limit > 1000 ? '∞' : limit}</span>
                           <Progress value={(used / (limit > 1000 ? 100 : limit)) * 100} className="h-1.5 w-16 mt-0.5" />
                        </div>
                    </div>
                )}
                <Tabs value={mode} onValueChange={(v) => setMode(v as 'chat' | 'image')} className="w-[200px]">
                    <TabsList className="grid w-full grid-cols-2">
                        <TabsTrigger value="chat">Чат</TabsTrigger>
                        <TabsTrigger value="image">Фото</TabsTrigger>
                    </TabsList>
                </Tabs>
            </div>
        </CardHeader>
        <CardContent className="flex-1 p-0 overflow-hidden">
          <ScrollArea className="h-full p-4">
            <div className="space-y-4">
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`flex gap-3 ${
                    m.role === 'user' ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {m.role === 'assistant' && (
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <Bot className="h-4 w-4 text-primary" />
                    </div>
                  )}
                  <div
                    className={`rounded-lg px-4 py-2 max-w-[80%] text-sm ${
                      m.role === 'user'
                        ? 'bg-primary text-primary-foreground'
                        : 'bg-muted'
                    }`}
                  >
                    {m.imageUrl && m.role === 'user' && (
                        <div className="mb-2 rounded-md overflow-hidden">
                            <img 
                                src={m.imageUrl} 
                                alt="Uploaded content" 
                                className="max-w-full h-auto max-h-[200px] object-cover"
                                onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                    e.currentTarget.nextElementSibling?.classList.remove('hidden');
                                }}
                            />
                            <a href={m.imageUrl} target="_blank" rel="noopener noreferrer" className="hidden text-xs underline break-all text-blue-500 hover:text-blue-700">
                                Не удалось загрузить предпросмотр. Открыть изображение
                            </a>
                        </div>
                    )}
                    {m.type === 'image' && m.imageUrl ? (
                        <div>
                             <img 
                                src={m.imageUrl} 
                                alt="Generated content" 
                                className="max-w-full h-auto rounded-md"
                                onError={(e) => {
                                    e.currentTarget.style.display = 'none';
                                    e.currentTarget.nextElementSibling?.classList.remove('hidden');
                                }} 
                             />
                             <div className="hidden mt-2">
                                <p className="text-xs text-muted-foreground mb-1">Не удалось отобразить изображение напрямую:</p>
                                <a href={m.imageUrl} target="_blank" rel="noopener noreferrer" className="text-sm underline text-blue-500 break-all">
                                    Ссылка на изображение
                                </a>
                             </div>
                        </div>
                    ) : (
                        <div className={`prose prose-sm max-w-none [&>.math-display]:overflow-x-auto [&>.math-display]:my-2 
                            prose-code:text-foreground prose-code:bg-muted-foreground/20 prose-code:px-1 prose-code:rounded prose-code:before:content-none prose-code:after:content-none
                            prose-a:text-blue-500 hover:prose-a:text-blue-400
                            prose-headings:text-foreground prose-strong:text-foreground prose-ul:text-foreground prose-ol:text-foreground
                            ${m.role === 'user' ? 'prose-invert text-primary-foreground' : 'dark:prose-invert text-foreground'}
                        }`}>
                            <ReactMarkdown 
                                remarkPlugins={[remarkMath]} 
                                rehypePlugins={[rehypeKatex]}
                                components={{
                                    p: ({node, ...props}) => <p className="mb-2 last:mb-0" {...props} />,
                                    a: ({node, ...props}) => <a target="_blank" rel="noopener noreferrer" {...props} />,
                                }}
                            >
                                {m.content}
                            </ReactMarkdown>
                        </div>
                    )}
                  </div>
                  {m.role === 'user' && (
                     <div className="h-8 w-8 rounded-full bg-muted flex items-center justify-center shrink-0">
                        <User className="h-4 w-4" />
                    </div>
                  )}
                </div>
              ))}
              {isLoading && (
                 <div className="flex gap-3 justify-start">
                    <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center shrink-0">
                        <Bot className="h-4 w-4 text-primary" />
                    </div>
                    <div className="bg-muted rounded-lg px-4 py-2 text-sm flex items-center">
                        <Loader2 className="h-4 w-4 animate-spin mr-2" />
                        <span>{mode === 'image' ? 'Генерирую изображение...' : 'Печатает...'}</span>
                    </div>
                 </div>
              )}
               <div ref={scrollRef} />
            </div>
          </ScrollArea>
        </CardContent>
        <CardFooter className="border-t p-3 flex-col gap-2">
          {selectedImage && (
              <div className="w-full flex items-center gap-2 p-2 bg-muted/50 rounded-md">
                  <div className="h-10 w-10 relative rounded overflow-hidden">
                      <img src={selectedImage} alt="Preview" className="h-full w-full object-cover" />
                  </div>
                  <span className="text-xs text-muted-foreground flex-1 truncate">Изображение выбрано</span>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => setSelectedImage(null)}>
                      <X className="h-4 w-4" />
                  </Button>
              </div>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="flex w-full items-center gap-2"
          >
            <Input
              type="file"
              accept="image/*"
              className="hidden"
              ref={fileInputRef}
              onChange={handleImageSelect}
            />
            <Button 
                type="button" 
                variant="outline" 
                size="icon" 
                onClick={() => fileInputRef.current?.click()}
                disabled={isLoading || mode === 'image'} 
            >
                <ImageIcon className="h-4 w-4" />
            </Button>
            <Input
              placeholder={mode === 'image' ? "Функция в разработке..." : "Введите сообщение..."}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              className="flex-1"
              disabled={isLoading || mode === 'image'}
            />
            <Button type="submit" size="icon" disabled={(!input.trim() && !selectedImage) || isLoading || mode === 'image'}>
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <SendIcon className="h-4 w-4" />}
              <span className="sr-only">Отправить</span>
            </Button>
          </form>
        </CardFooter>
      </Card>
    </div>
  )
}
