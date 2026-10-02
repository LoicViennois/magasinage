import { CircleAlert, CircleCheck } from "lucide-react";
import { Alert, AlertDescription } from "#/components/ui/alert";

export type FormMessageState = {
  tone: "error" | "success";
  text: string;
} | null;

/**
 * Announces the outcome of a form submission to assistive technologies.
 */
export function FormMessage({ message }: { message: FormMessageState }) {
  if (!message) {
    return null;
  }
  const isError = message.tone === "error";
  return (
    <Alert
      variant={isError ? "destructive" : "default"}
      role={isError ? "alert" : "status"}
    >
      {isError ? (
        <CircleAlert aria-hidden="true" />
      ) : (
        <CircleCheck aria-hidden="true" />
      )}
      <AlertDescription>{message.text}</AlertDescription>
    </Alert>
  );
}
