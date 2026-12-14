import { QueryClientProvider } from '@tanstack/react-query';
import { RouterProvider } from 'react-router';
import { AuthProvider } from '@/app/providers/AuthProvider';
import { TiempoRealProvider } from '@/shared/tiempo-real/TiempoRealProvider';
import { IconoPestana } from '@/features/configuracion/MarcaTienda';
import { queryClient } from './providers/queryClient';
import { router } from './router/index';

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <IconoPestana />
      <AuthProvider>
        <TiempoRealProvider>
          <RouterProvider router={router} />
        </TiempoRealProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
}
