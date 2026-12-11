import type { ReactNode } from "react";
import { useState } from "react";
import { Navigate, Route, Routes } from "react-router";
import { AppShell } from "@/components/shell/AppShell";
import { RequireAuth } from "@/components/shell/RequireAuth";
import { AppSplash, WelcomePage, WELCOMED_KEY } from "@/components/AppLaunch";
import { isStandaloneApp } from "@/lib/standalone";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import Login from "@/pages/Login";
import GetAppPage from "@/pages/GetApp";
import ShopHomePage from "@/pages/order/HomePage";
import ShopCartPage from "@/pages/order/CartPage";
import ShopOrdersPage from "@/pages/order/OrdersPage";
import CheckoutPage from "@/pages/order/CheckoutPage";
import TrackPage from "@/pages/order/TrackPage";
import OrderAccountPage from "@/pages/order/AccountPage";
import AddressesPage from "@/pages/order/AddressesPage";
import FavoritesPage from "@/pages/order/FavoritesPage";
import NotificationsPage from "@/pages/order/NotificationsPage";
import TransactionsPage from "@/pages/order/TransactionsPage";
import PromosPage from "@/pages/order/PromosPage";
import HelpPage from "@/pages/order/HelpPage";
import PayConfirmPage, { DevPayPage } from "@/pages/order/PayPages";
import StaffPage from "@/pages/Staff";
import AccountPage from "@/pages/Account";
import MenuPage from "@/pages/Menu";
import PosPage from "@/pages/Pos";
import DisplayPage from "@/pages/Display";
import SalesPage from "@/pages/Sales";
import OrdersPage from "@/pages/Orders";
import MoneyPage from "@/pages/Money";
import AccountsPage from "@/pages/Accounts";
import PayrollPage from "@/pages/Payroll";
import PayrollRunPage from "@/pages/PayrollRun";
import ActivityPage from "@/pages/Activity";
import CustomersPage from "@/pages/Customers";
import StockPage from "@/pages/Stock";
import StockItemPage from "@/pages/StockItem";
import AttendancePage from "@/pages/Attendance";
import ReportsPage from "@/pages/Reports";
import SettingsPage from "@/pages/Settings";
import SettlementsPage from "@/pages/Settlements";
import PermissionsPage from "@/pages/Permissions";
import RidersPage from "@/pages/Riders";

/** Wrap a page in the nav item's permission gate (looked up by path). */
function gated(path: string, page: ReactNode) {
  const item = ALL_NAV_ITEMS.find((i) => i.path === path);
  return <RequireAuth item={item}>{page}</RequireAuth>;
}

/**
 * Installed-app entry: first launch shows the welcome page; after that the
 * bare path goes straight into the shop. Browsers always go to the shop.
 */
function RootEntry() {
  const [welcomed] = useState(() => {
    try {
      return localStorage.getItem(WELCOMED_KEY) === "1";
    } catch {
      return true;
    }
  });
  if (isStandaloneApp() && !welcomed) return <WelcomePage />;
  return <Navigate to="/order" replace />;
}

export default function App() {
  const [standalone] = useState(() => isStandaloneApp());
  return (
    <>
      {standalone && <AppSplash />}
      <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/get-app" element={<GetAppPage />} />
      <Route path="/display" element={<DisplayPage />} />
      {/* Public customer shop — no staff login */}
      <Route path="/order" element={<ShopHomePage />} />
      <Route path="/order/cart" element={<ShopCartPage />} />
      <Route path="/order/orders" element={<ShopOrdersPage />} />
      <Route path="/order/checkout" element={<CheckoutPage />} />
      <Route path="/order/track" element={<TrackPage />} />
      <Route path="/order/account" element={<OrderAccountPage />} />
      <Route path="/order/addresses" element={<AddressesPage />} />
      <Route path="/order/favorites" element={<FavoritesPage />} />
      <Route path="/order/notifications" element={<NotificationsPage />} />
      <Route path="/order/transactions" element={<TransactionsPage />} />
      <Route path="/order/promos" element={<PromosPage />} />
      <Route path="/order/support" element={<HelpPage />} />
      <Route path="/order/pay/confirm" element={<PayConfirmPage />} />
      <Route path="/order/pay/dev" element={<DevPayPage />} />
      {/* Bare domain lands customers straight in the shop — staff use /login */}
      <Route path="/" element={<RootEntry />} />
      <Route
        element={
          <RequireAuth>
            <AppShell />
          </RequireAuth>
        }
      >
        <Route path="/pos" element={gated("/pos", <PosPage />)} />
        <Route path="/orders" element={gated("/orders", <OrdersPage />)} />
        <Route path="/sales" element={gated("/sales", <SalesPage />)} />
        <Route path="/customers" element={gated("/customers", <CustomersPage />)} />
        <Route path="/stock" element={gated("/stock", <StockPage />)} />
        <Route path="/stock/:id" element={gated("/stock", <StockItemPage />)} />
        <Route path="/attendance" element={<AttendancePage />} />
        <Route path="/account" element={<AccountPage />} />
        <Route path="/menu" element={gated("/menu", <MenuPage />)} />
        <Route path="/money" element={gated("/money", <MoneyPage />)} />
        <Route path="/accounts" element={gated("/accounts", <AccountsPage />)} />
        <Route path="/payroll" element={gated("/payroll", <PayrollPage />)} />
        <Route path="/payroll/:id" element={gated("/payroll", <PayrollRunPage />)} />
        <Route path="/activity" element={gated("/activity", <ActivityPage />)} />
        <Route path="/reports" element={gated("/reports", <ReportsPage />)} />
        <Route path="/settlements" element={gated("/settlements", <SettlementsPage />)} />
        <Route path="/staff" element={gated("/staff", <StaffPage />)} />
        <Route path="/riders" element={gated("/riders", <RidersPage />)} />
        <Route path="/settings" element={gated("/settings", <SettingsPage />)} />
        <Route path="/permissions" element={gated("/permissions", <PermissionsPage />)} />
      </Route>
      <Route path="*" element={<Navigate to="/order" replace />} />
      </Routes>
    </>
  );
}
