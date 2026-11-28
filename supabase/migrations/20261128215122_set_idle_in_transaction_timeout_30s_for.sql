alter role authenticator set idle_in_transaction_session_timeout = '30s';
alter role anon set idle_in_transaction_session_timeout = '30s';
alter role authenticated set idle_in_transaction_session_timeout = '30s';