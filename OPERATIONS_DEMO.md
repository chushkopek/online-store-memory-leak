# Operations Demo

This storefront sends normal cart activity to the backend whenever a customer adds an item to the
bag. The backend keeps recent order activity in memory and, after enough cart events, the API pod
terminates. The cluster alerting path then treats that as a real service-down incident.

## Request Flow

```txt
Customer adds items to bag
-> POST /api/cart/activity
-> api-chushkopek stores recent cart activity in process memory
-> api-chushkopek process exits after the configured event limit
-> Kubernetes restarts the API pod
-> Grafana ServiceDown alert detects the unavailable backend
```

In the cluster, the shared Gateway routes:

```txt
localhost /*     -> storefront
localhost /api/* -> api-chushkopek
```

## Trigger From The Storefront

Open the storefront and add products to the bag several times. By default, the backend terminates on
the fifth cart activity request.

For local cluster access:

```sh
kubectl --kubeconfig /Users/filio/Downloads/digithon-team.kubeconfig \
  -n envoy-gateway-system port-forward \
  svc/envoy-envoy-gateway-system-shared-gateway-0ee10bef 18082:80
```

Then open:

```txt
http://localhost:18082/
```

## Trigger From A Script

```sh
export CHUSHKOPEK_API_URL="http://localhost:18082"

curl -i -X POST "$CHUSHKOPEK_API_URL/api/cart/activity" \
  -H "Content-Type: application/json" \
  -d '{
    "item": {
      "id": "ember-grate",
      "name": "Ember Grate Roaster",
      "price": 129
    },
    "quantity": 1,
    "bagCount": 1,
    "subtotal": 129
  }'
```

Repeat the request until the backend pod restarts.

## Backend Controls

The API service reads:

```txt
ORDER_ACTIVITY_EVENT_LIMIT
ORDER_ACTIVITY_RETAINED_MIB
```

Defaults:

```txt
ORDER_ACTIVITY_EVENT_LIMIT=5
ORDER_ACTIVITY_RETAINED_MIB=64
```

The deployed cluster currently uses the defaults.

## Verify The Incident Signal

```sh
kubectl --kubeconfig /Users/filio/Downloads/digithon-team.kubeconfig \
  -n demo get pods -l app=api-chushkopek

kubectl --kubeconfig /Users/filio/Downloads/digithon-team.kubeconfig \
  -n demo rollout status deployment/api-chushkopek
```

After the backend exits, the pod restart count should increase and the deployment may briefly show
`0/1` ready while Kubernetes replaces the process.
