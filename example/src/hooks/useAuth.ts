import { useCallback, useState } from 'react';
import { useAuthContext } from '../contexts/AuthContext';

interface AuthState {
  isLoading: boolean;
  error: string | null;
}

/**
 * Custom hook for authentication management
 *
 * This hook manages the complete authentication flow for accessing DRM-protected content:
 * 1. Login with demo credentials (phone-based OTP verification)
 * 2. Fetch Pallycon DRM tokens for content protection
 * 3. Automatic token refresh when API calls fail with 401/400 errors
 *
 * The authentication is required because our platform's videos are protected and
 * require valid user sessions to generate DRM tokens.
 */
export const useAuth = () => {
  const { accessToken, setAccessToken, isAuthenticated } = useAuthContext();
  const [authState, setAuthState] = useState<AuthState>({
    isLoading: false,
    error: null,
  });

  // Authentication API functions - Demo credentials for Bitmovin team testing
  const getOTP = async (): Promise<string> => {
    const response = await fetch('https://api-prod-new.tagmango.com/get-otp', {
      method: 'POST',
      headers: {
        'accept': 'application/json, text/plain, */*',
        'accept-language': 'en-GB,en;q=0.9',
        'cache-control': 'no-cache',
        'content-type': 'application/json',
        'dnt': '1',
        'origin': 'https://learn.macrameartisthub.com',
        'pragma': 'no-cache',
        'priority': 'u=1, i',
        'referer': 'https://learn.macrameartisthub.com/',
        'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': '"macOS"',
        'sec-fetch-dest': 'empty',
        'sec-fetch-mode': 'cors',
        'sec-fetch-site': 'cross-site',
        'user-agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36',
        'x-page-url': '/web/login',
        'x-platform': 'web',
        'x-timezone-offset': '330',
        'x-whitelabel-creator': '65c37084c4906ea5538afefd',
        'x-whitelabel-host': 'learn.macrameartisthub.com',
      },
      body: JSON.stringify({
        phone: '1223334445',
        country: 'IN',
        userAgent: 'Macintosh/10.157/Chrome/139',
      }),
    });

    console.log('getOTP response status:', response.status);
    console.log('getOTP response ok:', response.ok);

    if (!response.ok) {
      const errorText = await response.text();
      console.log('getOTP error response body:', errorText);
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('getOTP response data:', data);

    if (data.code !== 0) {
      throw new Error(`Failed to get OTP: ${data.message || 'Unknown error'}`);
    }
    return data.result;
  };

  const verifyOTP = async (): Promise<string> => {
    const response = await fetch(
      'https://api-prod-new.tagmango.com/verify-otp',
      {
        method: 'POST',
        headers: {
          'accept': 'application/json, text/plain, */*',
          'accept-language': 'en-GB,en;q=0.9',
          'cache-control': 'no-cache',
          'content-type': 'application/json',
          'dnt': '1',
          'origin': 'https://learn.macrameartisthub.com',
          'pragma': 'no-cache',
          'priority': 'u=1, i',
          'referer': 'https://learn.macrameartisthub.com/',
          'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
          'sec-ch-ua-mobile': '?0',
          'sec-ch-ua-platform': '"macOS"',
          'sec-fetch-dest': 'empty',
          'sec-fetch-mode': 'cors',
          'sec-fetch-site': 'cross-site',
          'user-agent':
            'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36',
          'x-page-url': '/web/login',
          'x-platform': 'web',
          'x-timezone-offset': '330',
          'x-whitelabel-creator': '65c37084c4906ea5538afefd',
          'x-whitelabel-host': 'learn.macrameartisthub.com',
        },
        body: JSON.stringify({
          phone: '1223334445',
          otp: '123456',
          userAgent: 'Macintosh/10.157/Chrome/139',
          logoutAll: true,
        }),
      }
    );

    console.log('verifyOTP response status:', response.status);
    console.log('verifyOTP response ok:', response.ok);

    if (!response.ok) {
      const errorText = await response.text();
      console.log('verifyOTP error response body:', errorText);
      throw new Error(`HTTP ${response.status}: ${errorText}`);
    }

    const data = await response.json();
    console.log('verifyOTP response data:', data);

    if (data.code !== 0) {
      throw new Error(
        `Failed to verify OTP: ${data.message || 'Unknown error'}`
      );
    }
    return data.result.accessToken;
  };

  const login = useCallback(async (): Promise<void> => {
    try {
      setAuthState({ isLoading: true, error: null });

      console.log('Starting authentication with demo credentials...');

      // Step 1: Get OTP
      console.log('Getting OTP...');
      await getOTP();
      console.log('OTP sent successfully');

      // Step 2: Verify OTP and get access token
      console.log('Verifying OTP...');
      const token = await verifyOTP();

      setAccessToken(token);
      console.log('Authentication successful! Access token:', token);

      setAuthState({ isLoading: false, error: null });
    } catch (error) {
      console.error('Authentication failed:', error);
      const errorMessage =
        error instanceof Error ? error.message : 'Authentication failed';
      setAuthState({ isLoading: false, error: errorMessage });
      throw error;
    }
  }, [setAccessToken]);

  const logout = useCallback(() => {
    setAccessToken(null);
    setAuthState({ isLoading: false, error: null });
  }, [setAccessToken]);

  /**
   * Fetches Pallycon DRM token for content protection
   *
   * This API call requires authentication and returns a persistent DRM token
   * that works for both online streaming and offline playback. The same token
   * is used for both scenarios in our implementation.
   *
   * Features automatic token refresh: if the API returns 401/400, it will
   * automatically re-authenticate and retry the request.
   *
   * @param contentId - The unique identifier for the content
   * @param drmType - The DRM type (defaults to 'Widevine')
   * @returns Promise<string> - The Pallycon custom data token
   */
  const fetchPallyconToken = useCallback(
    async (
      contentId: string,
      drmType: string = 'Widevine'
    ): Promise<string> => {
      if (!accessToken) {
        throw new Error('No access token available');
      }

      const makeRequest = async (token: string): Promise<string> => {
        const response = await fetch(
          'https://api-prod-new.tagmango.com/fetch-pallycon-token',
          {
            method: 'POST',
            headers: {
              'accept': 'application/json, text/plain, */*',
              'accept-language': 'en-GB,en;q=0.9',
              'authorization': `Bearer ${token}`,
              'cache-control': 'no-cache',
              'content-type': 'application/json',
              'dnt': '1',
              'origin': 'https://learn.macrameartisthub.com',
              'pragma': 'no-cache',
              'priority': 'u=1, i',
              'referer': 'https://learn.macrameartisthub.com/',
              'sec-ch-ua': '"Chromium";v="139", "Not;A=Brand";v="99"',
              'sec-ch-ua-mobile': '?0',
              'sec-ch-ua-platform': '"macOS"',
              'sec-fetch-dest': 'empty',
              'sec-fetch-mode': 'cors',
              'sec-fetch-site': 'cross-site',
              'user-agent':
                'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Safari/537.36',
              'x-page-url': '/web/courses/65e6eee8a8ba665a5da99667',
              'x-platform': 'web',
              'x-timezone-offset': '330',
              'x-whitelabel-creator': '65c37084c4906ea5538afefd',
              'x-whitelabel-host': 'learn.macrameartisthub.com',
            },
            body: JSON.stringify({
              contentId,
              drmType,
              persistent: true, // This ensures the token works for offline playback
            }),
          }
        );

        console.log('fetchPallyconToken response status:', response.status);
        console.log('fetchPallyconToken response ok:', response.ok);

        if (!response.ok) {
          const errorText = await response.text();
          console.log('fetchPallyconToken error response body:', errorText);
          throw new Error(`HTTP ${response.status}: ${errorText}`);
        }

        const data = await response.json();
        console.log('fetchPallyconToken response data:', data);

        if (data.code !== 0) {
          throw new Error(
            `Failed to fetch Pallycon token: ${data.message || 'Unknown error'}`
          );
        }

        return data.result;
      };

      try {
        // First attempt with current token
        return await makeRequest(accessToken);
      } catch (error) {
        console.log(
          "First attempt failed, checking if it's a 401/400 auth error..."
        );

        // Check if it's an authentication error (401 or 400)
        if (
          error instanceof Error &&
          (error.message.includes('HTTP 401') ||
            error.message.includes('HTTP 400'))
        ) {
          console.log(
            'Authentication error detected, attempting to refresh token...'
          );

          try {
            // Attempt to get a new token
            await login();

            // Retry the request with the new token
            if (accessToken) {
              console.log('Retrying with new token...');
              return await makeRequest(accessToken);
            } else {
              throw new Error('Failed to get new access token');
            }
          } catch (refreshError) {
            console.error('Token refresh failed:', refreshError);
            throw new Error(
              'Authentication failed and token refresh unsuccessful'
            );
          }
        }

        // If it's not an auth error, re-throw the original error
        throw error;
      }
    },
    [accessToken, login]
  );

  return {
    // State
    accessToken,
    isAuthenticated,
    isLoading: authState.isLoading,
    error: authState.error,

    // Actions
    login,
    logout,
    fetchPallyconToken,
  };
};
