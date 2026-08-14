import NextAuth from "next-auth";
import Google from "next-auth/providers/google";

// Google sign-in for Backstage. Two gates stack: the OAuth app is Internal to
// the treatswithjellie.com Workspace (Google refuses anyone else), and this
// callback pins the one allowed account, so a future Workspace teammate still
// can't reach admin unless deliberately added here.
const ALLOWED = ["julieyue@treatswithjellie.com"];

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID ?? "",
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
    }),
  ],
  callbacks: {
    signIn({ profile }) {
      return ALLOWED.includes(profile?.email ?? "");
    },
  },
});
