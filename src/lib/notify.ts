import { toast } from "#/components/ui/toast";
import { getErrorMessage } from "#/lib/errors";

/**
 * Shows a localized toast for an error thrown by a Convex function.
 */
export function notifyError(error: unknown) {
  toast.add({ title: getErrorMessage(error), type: "error" });
}

export function notifySuccess(title: string) {
  toast.add({ title, type: "success" });
}
