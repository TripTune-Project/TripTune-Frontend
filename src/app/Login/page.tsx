'use client';

import { useEffect, useState } from 'react';
import LoginForm from '@/components/Feature/Login/LoginForm';
import VerificationLoading from '@/components/Common/VerificationLoading';
import useAuth from '@/hooks/useAuth';
import Alert from '@mui/material/Alert';
import Snackbar from '@mui/material/Snackbar';

export default function LoginPage() {
  const { isAuthenticated, isLoading } = useAuth();
  const [openSnackbar, setOpenSnackbar] = useState(false);

  useEffect(() => {
    if (!isLoading && isAuthenticated) {
      setOpenSnackbar(true);
      const timer = setTimeout(() => {
        const redirectPath = localStorage.getItem('redirectAfterLogin') || '/';
        localStorage.removeItem('redirectAfterLogin');
        // LoginForm과 같은 이유로 페이지를 새로 불러온다 (다른 탭에서 다른 계정으로 로그인한 경우)
        window.location.replace(redirectPath);
      }, 1500);
      return () => clearTimeout(timer);
    }
  }, [isLoading, isAuthenticated]);

  const handleCloseSnackbar = () => {
    setOpenSnackbar(false);
  };

  return (
    <>
      {isLoading ? <VerificationLoading /> : <LoginForm />}

      <Snackbar
        open={openSnackbar}
        autoHideDuration={1500}
        onClose={handleCloseSnackbar}
        anchorOrigin={{ vertical: 'top', horizontal: 'center' }}
      >
        <Alert
          onClose={handleCloseSnackbar}
          severity='info'
          sx={{ width: '100%' }}
        >
          이미 로그인되어 있습니다. 잠시 후 이동합니다.
        </Alert>
      </Snackbar>
    </>
  );
}
