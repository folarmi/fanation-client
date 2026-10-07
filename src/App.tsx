import { ThemeChrome } from "@/components/theme";
import AppRoutes from "@/router/app-routes";
import StoreProvider from "./services/features/StoreProvider";
import QueryClientContextProvider from "./services/QueryClientContextProvider";
import { NotificationsProvider } from "./context/NotificationsContext";

export default function App() {
  return (
    <>
      <StoreProvider>
        <QueryClientContextProvider>
          <NotificationsProvider>
            <ThemeChrome />
            <AppRoutes />
          </NotificationsProvider>
        </QueryClientContextProvider>
      </StoreProvider>
    </>
  );
}
