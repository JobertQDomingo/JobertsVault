import { createBrowserRouter, Navigate, type RouteObject } from "react-router";
import { AppShell, Root } from "./components/AppShell";
import { CheckinError, CheckinScreen } from "./features/check-in/CheckinScreen";
import { AccountDetailsScreen } from "./features/accounts/AccountDetailsScreen";
import { AccountsScreen } from "./features/accounts/AccountsScreen";
import { BudgetsScreen } from "./features/budgets/BudgetsScreen";
import { SettingsScreen } from "./features/settings/SettingsScreen";
import { WelcomeScreen } from "./features/onboarding/WelcomeScreen";
import { DashboardScreen } from "./features/dashboard/DashboardScreen";
import { GoalsScreen } from "./features/goals/GoalsScreen";
import { ForecastScreen } from "./features/forecast/ForecastScreen";
import { DebtFreeScreen } from "./features/loans/DebtFreeScreen";
import { LevelScreen } from "./features/level/LevelScreen";
import { RecurringScreen } from "./features/recurring/RecurringScreen";
import { ReportsScreen } from "./features/reports/ReportsScreen";
import { TransactionsScreen } from "./features/transactions/TransactionsScreen";

// The routes (ARCHITECTURE §5.4). Each screen's `handle.title` is the top bar's title.
export const routes: RouteObject[] = [
  // The first-launch form fills the window, without the sidebar (ONB-1).
  { path: "welcome", element: <WelcomeScreen /> },
  {
    // Quick-add, Ctrl+N and the check-in guard, over the shell and the check-in (ARCHITECTURE §5.4).
    element: <Root />,
    children: [
      // A full-window route like /welcome, so quick-add opens over it as a plain dialog (CHK-2).
      // A render error gets a page with a way out, so it never locks the app (CHK-10).
      {
        path: "check-in",
        element: <CheckinScreen />,
        errorElement: <CheckinError />,
      },
      {
        element: <AppShell />,
        children: [
          {
            index: true,
            element: <DashboardScreen />,
            handle: { title: "Dashboard" },
          },
          {
            path: "transactions",
            element: <TransactionsScreen />,
            handle: { title: "Transactions" },
          },
          {
            path: "accounts",
            element: <AccountsScreen />,
            handle: { title: "Accounts" },
          },
          {
            path: "accounts/:id",
            element: <AccountDetailsScreen />,
            handle: { title: "Accounts" },
          },
          {
            path: "reports",
            element: <ReportsScreen />,
            handle: { title: "Reports" },
          },
          {
            path: "recurring",
            element: <RecurringScreen />,
            handle: { title: "Recurring" },
          },
          {
            path: "budgets",
            element: <BudgetsScreen />,
            handle: { title: "Budgets" },
          },
          {
            path: "goals",
            element: <GoalsScreen />,
            handle: { title: "Goals" },
          },
          {
            path: "debt-free",
            element: <DebtFreeScreen />,
            handle: { title: "Debt-free" },
          },
          {
            path: "forecast",
            element: <ForecastScreen />,
            handle: { title: "Forecast" },
          },
          {
            path: "level",
            element: <LevelScreen />,
            handle: { title: "Vault level" },
          },
          {
            path: "settings",
            element: <SettingsScreen />,
            handle: { title: "Settings" },
          },
          { path: "*", element: <Navigate to="/" replace /> },
        ],
      },
    ],
  },
];

export const router = createBrowserRouter(routes);
