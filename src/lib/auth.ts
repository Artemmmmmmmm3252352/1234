import { z } from "zod";

// Schema for User
export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().min(2),
  password: z.string().min(6),
  avatar: z.string().optional(),
  createdAt: z.string(),
  // New fields
  role: z.enum(['user', 'admin']).default('user'),
  balance: z.number().default(0),
  quota: z.object({
      used: z.number().default(0),
      lastReset: z.number().default(Date.now())
  }).default({ used: 0, lastReset: Date.now() }),
  inventory: z.array(z.string()).default([]), // Array of Product IDs
  subscription: z.object({
      plan: z.enum(["free", "standard", "premium"]), // Changed from pro/enterprise
      expiresAt: z.string().nullable()
  }).default({ plan: "free", expiresAt: null }),
  stats: z.object({
      tokensUsed: z.number(),
      chatsCount: z.number(),
      totalSpent: z.number()
  }).default({ tokensUsed: 0, chatsCount: 0, totalSpent: 0 }),
  transactions: z.array(z.object({
      id: z.string(),
      title: z.string(),
      date: z.string(),
      amount: z.number()
  })).default([])
});

export type User = z.infer<typeof UserSchema>;

// Mock Database Keys
const DB_USERS_KEY = "craft-studio-users";
const DB_SESSION_KEY = "craft-studio-session";

// Helper to get DB
const getDB = (): User[] => {
  const data = localStorage.getItem(DB_USERS_KEY);
  return data ? JSON.parse(data) : [];
};

// Helper to save DB
const saveDB = (users: User[]) => {
  localStorage.setItem(DB_USERS_KEY, JSON.stringify(users));
};

// Helper to update session
const updateSession = (user: User) => {
    const { password: _, ...userWithoutPassword } = user;
    localStorage.setItem(DB_SESSION_KEY, JSON.stringify(userWithoutPassword));
}

export const AuthService = {
  async login(email: string, password: string): Promise<User> {
    await new Promise((resolve) => setTimeout(resolve, 800)); // Simulate network delay
    
    const users = getDB();
    const user = users.find((u) => u.email === email && u.password === password);
    
    if (!user) {
      throw new Error("Invalid email or password");
    }
    
    // Defaulting missing fields for old users mechanism
    const fullUser = {
        ...user,
        role: user.role || 'user',
        balance: user.balance || 0,
        quota: user.quota || { used: 0, lastReset: Date.now() },
        inventory: user.inventory || [],
        subscription: user.subscription || { plan: "free", expiresAt: null },
        stats: user.stats || { tokensUsed: 0, chatsCount: 0, totalSpent: 0 },
        transactions: user.transactions || []
    }

    updateSession(fullUser);
    return fullUser;
  },

  async register(data: { email: string; password: string; name: string }): Promise<User> {
    await new Promise((resolve) => setTimeout(resolve, 800));
    
    const users = getDB();
    if (users.find((u) => u.email === data.email)) {
      throw new Error("User already exists");
    }

    const newUser: User = {
      id: Math.random().toString(36).substr(2, 9),
      email: data.email,
      password: data.password,
      name: data.name,
      createdAt: new Date().toISOString(),
      avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${data.name}`,
      role: data.email.includes('admin') ? 'admin' : 'user', // Auto-admin for emails with 'admin'
      balance: 0,
      quota: { used: 0, lastReset: Date.now() },
      inventory: [],
      subscription: { plan: "free", expiresAt: null },
      stats: { tokensUsed: 0, chatsCount: 0, totalSpent: 0 },
      transactions: []
    };

    saveDB([...users, newUser]);
    updateSession(newUser);
    return newUser;
  },

  /* ... logout and getSession remain same, updateProfile needs update ... */

  async logout(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 300));
    localStorage.removeItem(DB_SESSION_KEY);
  },

  async updateProfile(userId: string, data: Partial<User>): Promise<User> {
    await new Promise((resolve) => setTimeout(resolve, 100));
    
    const users = getDB();
    const index = users.findIndex(u => u.id === userId);
    
    if (index === -1) throw new Error("User not found");
    
    const updatedUser = { ...users[index], ...data };
    users[index] = updatedUser;
    
    saveDB(users);
    
    // Update session if it's the current user
    const currentSession = AuthService.getSession();
    if (currentSession && currentSession.id === userId) {
         updateSession(updatedUser);
    }
    
    const { password: _, ...userWithoutPassword } = updatedUser;
    return userWithoutPassword as User;
  },
  
  // NEW: Purchase Item
  async purchaseItem(userId: string, item: { id: string, title: string, price: number }): Promise<User> {
      await new Promise((resolve) => setTimeout(resolve, 1500)); // Processing payment
      
      const users = getDB();
      const index = users.findIndex(u => u.id === userId);
       if (index === -1) throw new Error("User not found");
       
       const user = users[index];
       if (user.inventory?.includes(item.id)) throw new Error("Item already owned");
       
       if ((user.balance || 0) < item.price) throw new Error("Недостаточно средств");

       const updatedUser = {
           ...user,
           balance: (user.balance || 0) - item.price,
           inventory: [...(user.inventory || []), item.id],
           stats: {
               ...user.stats,
               totalSpent: (user.stats?.totalSpent || 0) + item.price
           },
           transactions: [
               { id: Date.now().toString(), title: `Куплено: ${item.title}`, date: new Date().toISOString(), amount: item.price },
               ...(user.transactions || [])
           ]
       };
       
       users[index] = updatedUser;
       saveDB(users);
       updateSession(updatedUser);
       
       const { password: _, ...clean } = updatedUser;
       return clean as User;
  },

  // NEW: Update Subscription
  async updateSubscription(userId: string, plan: "free" | "pro" | "enterprise" | "standard" | "premium", price: number): Promise<User> {
        await new Promise((resolve) => setTimeout(resolve, 1500)); // Processing payment
      
      const users = getDB();
      const index = users.findIndex(u => u.id === userId);
       if (index === -1) throw new Error("User not found");
       
       const user = users[index];

       // Check balance if price > 0
       if (price > 0 && (user.balance || 0) < price) {
           throw new Error("Недостаточно средств на балансе");
       }

       const updatedUser = {
           ...user,
           balance: price > 0 ? (user.balance || 0) - price : (user.balance || 0),
           subscription: {
               plan: plan as any,
               expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // +30 days
           },
            stats: {
               ...user.stats,
               totalSpent: (user.stats?.totalSpent || 0) + price
           },
            transactions: [
               {
                   id: Math.random().toString(36).substr(2, 9),
                   title: `Subscription: ${plan.toUpperCase()}`,
                   date: new Date().toISOString(),
                   amount: price
               },
               ...(user.transactions || [])
           ]
       };
       
       users[index] = updatedUser;
       saveDB(users);
       updateSession(updatedUser);
       
       const { password: _, ...clean } = updatedUser;
       return clean as User;
  },

  // NEW: Top Up Balance
  async topUpBalance(userId: string, amount: number): Promise<User> {
      await new Promise((resolve) => setTimeout(resolve, 2000)); // Simulate processing
      
      const users = getDB();
      const index = users.findIndex(u => u.id === userId);
      if (index === -1) throw new Error("User not found");
       
      const user = users[index];
      
      const updatedUser = {
           ...user,
           balance: (user.balance || 0) + amount,
           transactions: [
               {
                   id: Math.random().toString(36).substr(2, 9),
                   title: 'Пополнение баланса',
                   date: new Date().toISOString(),
                   amount: amount // Store as positive value
               },
               ...(user.transactions || [])
           ]
      };

      // Fix for transaction amount logic: usually positive is +balance, negative is -balance.
      // But the current UI shows "-${tx.amount}".
      // Let's stick to positive numbers for amounts, and rely on title or UI to show +/-.
      // For consistency with existing `DashboardHome` logic `(<div>-${tx.amount}</div>)`, 
      // I should store negative number if I want it to appear as positive in history? 
      // No, `DashboardHome` hardcodes `-`.
      // I will need to update DashboardHome to handle topups correctly. 
      // For now let's just save positive amount.

      users[index] = updatedUser;
      saveDB(users);
      updateSession(updatedUser);
      
      const { password: _, ...clean } = updatedUser;
      return clean as User;
  },

  async changePassword(userId: string, current: string, newPass: string): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    const users = getDB();
    const index = users.findIndex(u => u.id === userId);
    
    if (index === -1) throw new Error("User not found");
    
    // In a real app we would hash passwords. Here they are plain text.
    if (users[index].password !== current) {
        throw new Error("Неверный текущий пароль");
    }

    users[index].password = newPass;
    saveDB(users);
    
    // Update session? Password is usually not in session object displayed to client (we strip it), 
    // but the session store logic in this file might rely on it?
    // updateSession strips password, so we don't need to update session storage for this change 
    // strictly speaking, unless we store the hash.
  },

  // NEW: Get System Stats for Admin
  getAdminStats(): { totalUsers: number; activeSubs: number; totalRevenue: number } {
      const users = getDB();
      
      const totalUsers = users.length;
      const activeSubs = users.filter(u => u.subscription?.plan !== 'free').length;
      
      // Calculate revenue based on totalSpent from all users
      const totalRevenue = users.reduce((acc, user) => acc + (user.stats?.totalSpent || 0), 0);

      return {
          totalUsers,
          activeSubs,
          totalRevenue
      };
  },

  getSession(): User | null {
    const data = localStorage.getItem(DB_SESSION_KEY);
    return data ? JSON.parse(data) : null;
  }
};
