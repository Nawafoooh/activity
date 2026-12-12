import { lazy } from "react";
import { LazyMotion, MotionConfig, domAnimation } from "motion/react";
import { createBrowserRouter, RouterProvider, Outlet } from "react-router-dom";
import { AuthProvider } from "./lib/auth";
import { GlobalStyles } from "./theme/GlobalStyles";
import { ToastProvider } from "./components/ui";
import { LoginPromptProvider } from "./components/LoginPrompt";
import { Shell } from "./components/Shell";
import { RouteError } from "./components/RouteError";
import Home from "./pages/Home";

// تقسيم الشيفرة: كل صفحة تُحمّل عند الحاجة
const Feed = lazy(() => import("./pages/Feed"));
const PostPage = lazy(() => import("./pages/PostPage"));
const Shorts = lazy(() => import("./pages/Shorts"));
const Discussions = lazy(() => import("./pages/Discussions"));
const Magazine = lazy(() => import("./pages/Magazine"));
const Article = lazy(() => import("./pages/Article"));
const Competitions = lazy(() => import("./pages/Competitions"));
const CompetitionPage = lazy(() => import("./pages/CompetitionPage"));
const Gallery = lazy(() => import("./pages/Gallery"));
const Excellence = lazy(() => import("./pages/Excellence"));
const About = lazy(() => import("./pages/About"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Login = lazy(() => import("./pages/Auth").then((m) => ({ default: m.Login })));
const Register = lazy(() => import("./pages/Auth").then((m) => ({ default: m.Register })));
const Me = lazy(() => import("./pages/Me").then((m) => ({ default: m.Me })));
const Notifications = lazy(() => import("./pages/Me").then((m) => ({ default: m.Notifications })));
const AdminRoutes = lazy(() => import("./admin/AdminApp"));

function Root() {
  return (
    <LoginPromptProvider>
      <Outlet />
    </LoginPromptProvider>
  );
}

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <RouteError />,
    children: [
      { path: "/admin/*", element: <AdminRoutes /> },
      {
        element: <Shell />,
        children: [
          { index: true, element: <Home /> },
          { path: "feed", element: <Feed /> },
          { path: "p/:id", element: <PostPage /> },
          { path: "shorts", element: <Shorts /> },
          { path: "discussions", element: <Discussions /> },
          { path: "magazine", element: <Magazine /> },
          { path: "magazine/:id", element: <Article /> },
          { path: "competitions", element: <Competitions /> },
          { path: "competitions/:id", element: <CompetitionPage /> },
          { path: "gallery", element: <Gallery /> },
          { path: "excellence", element: <Excellence /> },
          { path: "about", element: <About /> },
          { path: "login", element: <Login /> },
          { path: "register", element: <Register /> },
          { path: "me", element: <Me /> },
          { path: "me/notifications", element: <Notifications /> },
          { path: "*", element: <NotFound /> },
        ],
      },
    ],
  },
]);

export default function App() {
  return (
    <AuthProvider>
      <LazyMotion features={domAnimation} strict><MotionConfig reducedMotion="user">
      <GlobalStyles />
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
      </MotionConfig></LazyMotion>
    </AuthProvider>
  );
}
