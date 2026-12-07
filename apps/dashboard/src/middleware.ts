import { withAuth } from "next-auth/middleware";

export default withAuth({
  pages: {
    signIn: "/login",
  },
  secret: process.env.NEXTAUTH_SECRET?.trim() || undefined,
});

export const config = {
  matcher: ["/dashboard/:path*"],
};
