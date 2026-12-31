import { Link } from "react-router-dom";
import { FileText } from "lucide-react";
import { Button, Card, EmptyState } from "../ui";
import { formatDate } from "../../../utils/formatters";

export default function QuotationTab({ readOnly, customer, assessment }) {
  const existing = customer.quotations?.some(
    (quote) => quote.assessment_id === assessment?.id,
  );
  return (
    <Card>
      {assessment ? (
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="ui-title">
              {existing
                ? "Saved quotation"
                : readOnly
                  ? "No saved quotation"
                  : "Create a quotation"}
            </h2>
            <p className="mt-1 text-gray-500">
              Based on the assessment from {formatDate(assessment.created_at)}.
            </p>
          </div>
          {(!readOnly || existing) && (
            <Button
              as={Link}
              to={`/installer/customers/${customer.id}/quotation-builder`}
              state={{ assessmentId: assessment.id }}
            >
              <FileText size={16} />
              {existing
                ? readOnly
                  ? "View quotation"
                  : "Edit quotation"
                : "Open builder"}
            </Button>
          )}
        </div>
      ) : (
        <EmptyState
          title="Assessment required"
          description="Assess this customer’s energy needs before preparing a quotation."
        />
      )}
    </Card>
  );
}
